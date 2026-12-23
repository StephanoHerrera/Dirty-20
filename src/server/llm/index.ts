import type { Config } from '../config';
import { ProveedorMock } from './mock';
import { ProveedorOpenAI } from './openai';
import { ProveedorCadena } from './cadena';
import type { ProveedorLLM } from './tipos';
import { crearPrecio } from './precios';

export * from './tipos';
export { costo } from './precios';
export { ProveedorMock } from './mock';
export { ProveedorCadena } from './cadena';

const esLocal = (url: string) => /\/\/(localhost|127\.|0\.0\.0\.0|host\.docker\.internal)/i.test(url);

interface Datos {
  etiqueta: string;
  baseUrl: string;
  modelo: string;
  clave: string;
  precio?: { entrada?: number; cache?: number; salida?: number };
}

function proveedorDe(d: Datos): ProveedorOpenAI {
  const base = crearPrecio({ baseUrl: d.baseUrl, ...d.precio });
  return new ProveedorOpenAI({
    baseUrl: d.baseUrl,
    modelo: d.modelo,
    clave: d.clave || 'local',
    sinRazonamiento: /deepseek\.com/i.test(d.baseUrl),
    etiqueta: d.etiqueta,
    // Un modelo «:free» cuesta 0 aunque la respuesta traiga otro nombre.
    precio: /:free$/i.test(d.modelo) ? () => 0 : base,
    // Con respaldo no conviene esperar 3 minutos a una IA caída; los modelos locales sí necesitan margen.
    timeoutMs: esLocal(d.baseUrl) ? 180_000 : 90_000,
  });
}

/**
 * Elige el proveedor según .env. Con IA de respaldo o de emergencia configuradas, arma una cadena:
 * principal → respaldo → salvavidas. Cambiar de proveedor no toca el resto del código.
 */
export function crearProveedor(c: Config): ProveedorLLM {
  if (c.LLM_PROVIDER === 'mock') return new ProveedorMock(undefined, 25);
  // Los modelos locales (Ollama, LM Studio) no necesitan clave.
  if (!c.LLM_API_KEY && !esLocal(c.LLM_BASE_URL)) throw new Error('Falta LLM_API_KEY en .env (o usa LLM_PROVIDER=mock, o un modelo local)');
  const lista: Datos[] = [
    {
      etiqueta: 'principal',
      baseUrl: c.LLM_BASE_URL,
      modelo: c.LLM_MODEL,
      clave: c.LLM_API_KEY,
      precio: { entrada: c.LLM_PRECIO_ENTRADA, cache: c.LLM_PRECIO_CACHE, salida: c.LLM_PRECIO_SALIDA },
    },
  ];
  for (const [etiqueta, url, modelo, clave] of [
    ['respaldo', c.LLM_RESPALDO_BASE_URL, c.LLM_RESPALDO_MODEL, c.LLM_RESPALDO_API_KEY],
    ['salvavidas', c.LLM_SALVAVIDAS_BASE_URL, c.LLM_SALVAVIDAS_MODEL, c.LLM_SALVAVIDAS_API_KEY],
  ] as const) {
    // Solo cuenta si está completa: URL, modelo y clave (o un modelo local).
    if (url && modelo && (clave || esLocal(url))) lista.push({ etiqueta, baseUrl: url, modelo, clave: clave ?? '' });
  }
  if (lista.length === 1) return proveedorDe(lista[0]);
  return new ProveedorCadena(lista.map((d) => ({ nombre: d.etiqueta, proveedor: proveedorDe(d) })));
}

/** Para el mensaje de arranque: «modelo-a → modelo-b → modelo-c». */
export function describirIA(c: Config): string {
  if (c.LLM_PROVIDER === 'mock') return 'simulado';
  return [
    c.LLM_MODEL,
    c.LLM_RESPALDO_BASE_URL && c.LLM_RESPALDO_MODEL && c.LLM_RESPALDO_API_KEY ? c.LLM_RESPALDO_MODEL : null,
    c.LLM_SALVAVIDAS_BASE_URL && c.LLM_SALVAVIDAS_MODEL && c.LLM_SALVAVIDAS_API_KEY ? c.LLM_SALVAVIDAS_MODEL : null,
  ]
    .filter(Boolean)
    .join(' → ');
}
