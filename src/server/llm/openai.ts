import { ErrorLLM, type LlamadaHerramienta, type PeticionLLM, type ProveedorLLM, type RespuestaLLM, type Uso } from './tipos';

interface Opciones {
  baseUrl: string;
  modelo: string;
  clave: string;
  /** DeepSeek activa el razonamiento por defecto; para narrar se apaga (cuesta y tarda). */
  sinRazonamiento: boolean;
  timeoutMs?: number;
}

/** Proveedor para cualquier API compatible con OpenAI (DeepSeek por defecto), con streaming. */
export class ProveedorOpenAI implements ProveedorLLM {
  nombre = 'openai';
  constructor(private o: Opciones) {}

  async completar(p: PeticionLLM): Promise<RespuestaLLM> {
    const cuerpo: Record<string, unknown> = {
      model: this.o.modelo,
      messages: p.mensajes,
      max_tokens: p.maxTokens,
      stream: true,
      stream_options: { include_usage: true },
    };
    if (p.herramientas?.length) cuerpo.tools = p.herramientas;
    if (p.json) cuerpo.response_format = { type: 'json_object' };
    if (this.o.sinRazonamiento) cuerpo.thinking = { type: 'disabled' };

    const ctrl = new AbortController();
    // Los modelos locales en equipos modestos pueden tardar: margen amplio.
    const reloj = setTimeout(() => ctrl.abort(), this.o.timeoutMs ?? 180_000);
    p.signal?.addEventListener('abort', () => ctrl.abort());
    let r: Response;
    try {
      r = await fetch(`${this.o.baseUrl.replace(/\/$/, '')}/chat/completions`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${this.o.clave}` },
        body: JSON.stringify(cuerpo),
        signal: ctrl.signal,
      });
    } catch (e) {
      clearTimeout(reloj);
      throw new ErrorLLM(ctrl.signal.aborted ? 'La IA tardó demasiado en responder' : 'No se pudo conectar con la IA');
    }
    if (!r.ok) {
      clearTimeout(reloj);
      const detalle = (await r.text().catch(() => '')).slice(0, 300).replace(this.o.clave, '***');
      if (r.status === 401 || r.status === 403) throw new ErrorLLM('La clave de la IA no es válida (revisa LLM_API_KEY)', false);
      if (r.status === 402) throw new ErrorLLM('La cuenta de la IA no tiene saldo', false);
      throw new ErrorLLM(`La IA respondió con error ${r.status}${detalle ? `: ${detalle}` : ''}`, r.status === 429 || r.status >= 500);
    }

    let contenido = '';
    const llamadas: (LlamadaHerramienta & { _i: number })[] = [];
    let uso: Uso | null = null;
    let modelo = this.o.modelo;
    try {
      const lector = r.body!.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = '';
      for (;;) {
        const { value, done } = await lector.read();
        if (done) break;
        buffer += value;
        let fin: number;
        while ((fin = buffer.indexOf('\n')) >= 0) {
          const linea = buffer.slice(0, fin).trim();
          buffer = buffer.slice(fin + 1);
          if (!linea.startsWith('data:')) continue;
          const datos = linea.slice(5).trim();
          if (datos === '[DONE]') continue;
          const chunk = JSON.parse(datos);
          if (chunk.model) modelo = chunk.model;
          if (chunk.usage) {
            const u = chunk.usage;
            const hit = u.prompt_cache_hit_tokens ?? u.prompt_tokens_details?.cached_tokens ?? 0;
            uso = { cacheHit: hit, cacheMiss: u.prompt_cache_miss_tokens ?? Math.max(0, (u.prompt_tokens ?? 0) - hit), salida: u.completion_tokens ?? 0 };
          }
          const delta = chunk.choices?.[0]?.delta;
          if (!delta) continue;
          if (typeof delta.content === 'string' && delta.content) {
            contenido += delta.content;
            p.alTexto?.(delta.content);
          }
          for (const tc of delta.tool_calls ?? []) {
            let l = llamadas.find((x) => x._i === tc.index);
            if (!l) {
              l = { _i: tc.index, id: tc.id ?? `llamada-${tc.index}`, nombre: '', argumentos: '' };
              llamadas.push(l);
            }
            if (tc.id) l.id = tc.id;
            if (tc.function?.name) l.nombre += tc.function.name;
            if (tc.function?.arguments) l.argumentos += tc.function.arguments;
          }
        }
      }
    } catch (e) {
      throw new ErrorLLM(ctrl.signal.aborted ? 'La IA tardó demasiado en responder' : 'Se cortó la conexión con la IA');
    } finally {
      clearTimeout(reloj);
    }

    // Si el proveedor no informa el uso, se estima (≈4 caracteres por token).
    uso ??= {
      cacheHit: 0,
      cacheMiss: Math.ceil(JSON.stringify(p.mensajes).length / 4),
      salida: Math.ceil((contenido.length + llamadas.reduce((s, l) => s + l.argumentos.length, 0)) / 4),
    };
    return { contenido, llamadas: llamadas.map(({ _i, ...l }) => l), uso, modelo };
  }
}
