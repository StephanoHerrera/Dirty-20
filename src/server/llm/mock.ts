import type { LlamadaHerramienta, PeticionLLM, ProveedorLLM, RespuestaLLM } from './tipos';

type Guion = (p: PeticionLLM, n: number) => Partial<RespuestaLLM> | Promise<Partial<RespuestaLLM>>;

/**
 * Proveedor simulado: no gasta nada. Lee el contexto que arma el servidor y responde con
 * narraciones sencillas y herramientas razonables, suficiente para desarrollar y probar.
 * En pruebas se le puede dar un `guion` para controlar cada respuesta.
 */
export class ProveedorMock implements ProveedorLLM {
  nombre = 'mock';
  llamadas = 0;
  peticiones: PeticionLLM[] = [];
  constructor(
    public guion?: Guion,
    private pausaMs = 0,
  ) {}

  async completar(p: PeticionLLM): Promise<RespuestaLLM> {
    this.llamadas++;
    this.peticiones.push(p);
    const r = this.guion ? await this.guion(p, this.llamadas) : responder(p);
    const contenido = r.contenido ?? '';
    // Simula el streaming en trozos.
    for (const trozo of contenido.match(/.{1,24}/gs) ?? []) {
      if (this.pausaMs) await new Promise((res) => setTimeout(res, this.pausaMs));
      p.alTexto?.(trozo);
    }
    return {
      contenido,
      llamadas: r.llamadas ?? [],
      modelo: 'mock',
      uso: r.uso ?? { cacheHit: 0, cacheMiss: Math.ceil(JSON.stringify(p.mensajes).length / 4), salida: Math.ceil(contenido.length / 4) },
    };
  }
}

let contador = 0;
const llamada = (nombre: string, args: object): LlamadaHerramienta => ({ id: `mock-${++contador}`, nombre, argumentos: JSON.stringify(args) });

const IDEAS = ['Mirar alrededor con cuidado', 'Hablar con quien esté cerca', 'Seguir adelante', 'Buscar pistas en el suelo', 'Preparar el arma por si acaso', 'Descansar un momento', 'Gritar para ver quién responde', 'Revisar la mochila'];
const REACCIONES = [
  'un crujido, un olor a humo y una sombra que se aleja.',
  'a lo lejos ladra un perro y una ventana se cierra de golpe.',
  'el viento trae un murmullo que nadie sabe de dónde viene.',
  'una figura encapuchada los observa desde la esquina y desaparece.',
  'el suelo cruje bajo sus pies; algo se movió allá abajo.',
  'un cuervo se posa cerca y los mira como si entendiera.',
  'se oyen pasos apresurados que se pierden en la niebla.',
  'una luz parpadea en la distancia, como una señal.',
];
let vuelta = 0;
const sugerencias = () => {
  const i = vuelta++;
  return `\nSUGERENCIAS:\n- ${IDEAS[i % IDEAS.length]}\n- ${IDEAS[(i + 3) % IDEAS.length]}\n- ${IDEAS[(i + 5) % IDEAS.length]}`;
};
const SUGERENCIAS = { toString: sugerencias };
/** Al empezar, el DM simulado avisa que no es una IA de verdad. */
const AVISO =
  '\n\n(Aviso: este es el DM simulado, solo sirve para probar la mesa y repite frases de prueba. Para un DM de verdad configura una IA en el archivo .env; ver docs/ia.md.)';

function responder(p: PeticionLLM): Partial<RespuestaLLM> {
  const ultimo = p.mensajes.at(-1)!;
  const sistema = typeof p.mensajes[0].content === 'string' ? p.mensajes[0].content : '';
  if (p.json && (sistema.startsWith('Diseñas aventuras') || sistema.startsWith('Ordenas bosquejos'))) return { contenido: JSON.stringify(AVENTURA_MOCK) };
  if (p.json && sistema.startsWith('Eres el cronista de una partida de rol entre amigos'))
    return { contenido: JSON.stringify({ historia: 'El grupo exploró, discutió mucho y sobrevivió de milagro.', frase: '' }) };
  if (p.json)
    return {
      contenido: JSON.stringify({ nombre: 'Imagen misteriosa', descripcion: 'Una escena en tonos oscuros con detalles difíciles de distinguir.', etiquetas: ['misterio', 'fantasía'], tipo: 'lugar' }),
    };
  if (!p.herramientas) return { contenido: 'Resumen: el grupo avanza en su aventura, con heridas y alguna pista nueva.' };

  // Tras ejecutar herramientas: narra lo que pasó.
  if (ultimo.role === 'tool') {
    // Narra como DM, sin repetirle a la mesa los textos internos de las herramientas.
    const resultados = p.mensajes
      .slice(p.mensajes.findLastIndex((m) => m.role === 'assistant') + 1)
      .map((m) => (m.role === 'tool' ? String(m.content) : ''))
      .join(' ');
    const frase = /Tirada pedida/.test(resultados)
      ? 'Todos contienen el aliento: los dados decidirán.'
      : /Combate en marcha/.test(resultados)
        ? '¡Las armas salen de sus fundas! Empieza el combate.'
        : /Escena:/.test(resultados)
          ? 'El grupo llega a un lugar nuevo.'
          : 'El mundo responde a sus actos.';
    return { contenido: `${frase}${SUGERENCIAS}` };
  }

  const texto = typeof ultimo.content === 'string' ? ultimo.content : '';
  const entrada = texto.slice(texto.indexOf('## ENTRADA'));
  if (/COMIENZA LA AVENTURA/.test(entrada)) {
    return {
      contenido: 'Una brisa fría recorre el camino. La aventura comienza y todos los ojos se posan en ustedes.' + AVISO + SUGERENCIAS,
      llamadas: [llamada('cambiar_escena', { lugar: 'El comienzo del camino', objetivo: 'Descubrir qué está pasando' })],
    };
  }
  if (/RESULTADOS DE TIRADAS/.test(entrada)) {
    // «Grusha — Investigación (CD 12): 2 − 1 = 1 → FALLO.» → «Grusha no lo logra (Investigación).»
    const lineas = [...entrada.matchAll(/^(.+?) — (.+?)(?: \(CD \d+\))?(?: contra [^:]+)?: .*?→ (\S+)/gm)].map(
      ([, quien, que, res]) => `${quien} ${/ÉXITO|impacta|CRÍTICO/i.test(res) ? 'lo logra' : 'no lo logra'} (${que}).`,
    );
    return { contenido: `Los dados han hablado. ${lineas.join(' ') || 'Pasa algo inesperado.'}${SUGERENCIAS}` };
  }

  const acciones = [...entrada.matchAll(/<accion personaje="([^"]+)"[^>]*>([\s\S]*?)<\/accion>/g)].map((m) => ({ personaje: m[1], texto: m[2] }));
  const enCombate = !/COMBATE: ninguno/.test(texto);
  const monstruo = texto.match(/\[(m\d+)\] [^·\n]+· PV ([1-9]\d*)/)?.[1];
  for (const a of acciones) {
    if (/atac|golpe|disparo/i.test(a.texto)) {
      if (!enCombate) return { contenido: '', llamadas: [llamada('iniciar_combate', { monstruos: [{ id: 'goblin', cantidad: 2 }] })] };
      if (monstruo) return { contenido: '', llamadas: [llamada('pedir_tirada', { personaje: a.personaje, tipo: 'ataque', objetivo: monstruo, motivo: 'ataque' })] };
    }
    if (/busc|investig|examin|revis/i.test(a.texto))
      return { contenido: '', llamadas: [llamada('pedir_tirada', { personaje: a.personaje, tipo: 'prueba', habilidad: 'investigacion', cd: 12, motivo: 'buscar pistas', riesgo: 'pierden tiempo y algo se complica' })] };
    if (/descans/i.test(a.texto)) return { contenido: '', llamadas: [llamada('descansar', { tipo: 'corto' })] };
  }
  const quien = acciones.map((a) => a.personaje).join(', ') || 'el grupo';
  const hecho = acciones[0]?.texto.trim().slice(0, 80);
  return { contenido: `${hecho ? `«${hecho}». ` : ''}${quien} actúa y ${REACCIONES[vuelta++ % REACCIONES.length]}${SUGERENCIAS}` };
}

const escena = (n: number) => ({
  id: `e${n}`,
  nombre: `Escena ${n}`,
  tipo: 'exploración',
  descripcion: 'Un lugar extraño y lleno de niebla.',
  objetivo: 'Seguir la pista.',
  pnj: [{ nombre: 'Rosendo', rol: 'Guía', personalidad: 'Nervioso', sabe: 'El camino.' }],
  pistas: ['Huellas en el barro.'],
  encuentros: [{ monstruos: [{ id: 'goblin', cantidad: 2 }, { id: 'dragon-inventado', cantidad: 1 }], tactica: 'Atacan desde los arbustos.' }],
  tesoros: [{ nombre: 'Bolsa con 10 po', cantidad: 1 }],
  salidas: 'Adelante.',
});

const AVENTURA_MOCK = {
  titulo: 'La aventura sorpresa del mock',
  sinopsis: 'Una aventura de prueba.',
  duracion: '2 horas',
  nivel: '1',
  gancho: 'Alguien pide ayuda.',
  secreto: 'Todo era un sueño.',
  escenas: [escena(1), escena(2), escena(3)],
  finales: [{ nombre: 'Final feliz', condicion: 'Ganan.', resultado: 'Fiesta.' }],
  consejos: [],
};
