import { describe, expect, it } from 'vitest';
import { ErrorLLM, ProveedorCadena, type PeticionLLM, type ProveedorLLM, type RespuestaLLM } from '../src/server/llm';
import { crearProveedor } from '../src/server/llm';
import { config } from './ayuda';

const uso = { cacheHit: 0, cacheMiss: 1, salida: 1 };
/** Proveedor de prueba: escribe un poco y luego responde o falla según `falla`. */
function falso(nombre: string, falla: () => Error | null) {
  const p: ProveedorLLM & { veces: number } = {
    nombre,
    veces: 0,
    async completar(x: PeticionLLM): Promise<RespuestaLLM> {
      p.veces++;
      x.alTexto?.(`${nombre}…`);
      const e = falla();
      if (e) throw e;
      return { contenido: `hola desde ${nombre}`, llamadas: [], uso, modelo: nombre };
    },
  };
  return p;
}

describe('cadena de IA (principal → respaldo → salvavidas)', () => {
  it('si la principal llega a su límite, responde la de respaldo sin repetir texto, y la principal descansa', async () => {
    let ahora = 0;
    let limite = true;
    const a = falso('principal', () => (limite ? new ErrorLLM('La IA respondió con error 429: límite diario') : null));
    const b = falso('respaldo', () => null);
    const c = falso('salvavidas', () => null);
    const avisos: string[] = [];
    const cadena = new ProveedorCadena(
      [
        { nombre: 'principal', proveedor: a },
        { nombre: 'respaldo', proveedor: b },
        { nombre: 'salvavidas', proveedor: c },
      ],
      () => ahora,
      (m) => avisos.push(m),
    );
    let texto = '';
    const pedir = () => {
      texto = '';
      return cadena.completar({ mensajes: [], maxTokens: 10, alTexto: (d) => (texto += d), alReiniciar: () => (texto = '') });
    };
    expect((await pedir()).contenido).toBe('hola desde respaldo');
    expect(texto).toBe('respaldo…'); // lo que escribió la principal se borró
    expect(avisos[0]).toContain('paso a la respaldo');
    // Mientras descansa, ni se intenta.
    await pedir();
    expect([a.veces, b.veces, c.veces]).toEqual([1, 2, 0]);
    // Después del descanso se vuelve a probar, y si ya puede, responde.
    ahora += 6 * 60_000;
    limite = false;
    expect((await pedir()).contenido).toBe('hola desde principal');
  });

  it('si fallan principal y respaldo, entra el salvavidas; si fallan todas, avisa con el último error', async () => {
    const caida = () => new ErrorLLM('No se pudo conectar con la IA');
    const sinSaldo = () => new ErrorLLM('La cuenta de la IA no tiene saldo', false, true);
    const ok = new ProveedorCadena([
      { nombre: 'principal', proveedor: falso('principal', caida) },
      { nombre: 'respaldo', proveedor: falso('respaldo', sinSaldo) },
      { nombre: 'salvavidas', proveedor: falso('salvavidas', () => null) },
    ], undefined, () => {});
    expect((await ok.completar({ mensajes: [], maxTokens: 10 })).modelo).toBe('salvavidas');
    const nada = new ProveedorCadena([
      { nombre: 'principal', proveedor: falso('principal', caida) },
      { nombre: 'respaldo', proveedor: falso('respaldo', sinSaldo) },
    ], undefined, () => {});
    await expect(nada.completar({ mensajes: [], maxTokens: 10 })).rejects.toThrow('no tiene saldo');
  });

  it('un error de programación no se esconde pasando a otra IA', async () => {
    const b = falso('respaldo', () => null);
    const cadena = new ProveedorCadena([
      { nombre: 'principal', proveedor: falso('principal', () => new TypeError('bug')) },
      { nombre: 'respaldo', proveedor: b },
    ]);
    await expect(cadena.completar({ mensajes: [], maxTokens: 10 })).rejects.toThrow('bug');
    expect(b.veces).toBe(0);
  });

  it('se arma desde .env solo con los respaldos completos', () => {
    const base = { ...config, LLM_PROVIDER: 'openai' as const, LLM_BASE_URL: 'https://openrouter.ai/api/v1', LLM_MODEL: 'x:free', LLM_API_KEY: 'k' };
    expect(crearProveedor(base).nombre).toBe('openai');
    expect(crearProveedor({ ...base, LLM_RESPALDO_BASE_URL: 'https://api.deepseek.com', LLM_RESPALDO_MODEL: 'deepseek-flash' }).nombre).toBe('openai');
    expect(crearProveedor({ ...base, LLM_SALVAVIDAS_BASE_URL: 'https://api.deepseek.com', LLM_SALVAVIDAS_MODEL: 'deepseek-flash', LLM_SALVAVIDAS_API_KEY: 'd' }).nombre).toBe('cadena');
  });
});
