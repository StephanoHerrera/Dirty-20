import type { Uso } from './tipos';

type Precio = { cacheHit: number; cacheMiss: number; salida: number };

/**
 * Precios en dólares por millón de tokens. Se usa la tarifa de hora pico de DeepSeek
 * (la más cara) para que la estimación nunca se quede corta. Revisado el 22 dic 2026.
 */
const PRECIOS: Record<string, Precio> = {
  'deepseek-flash': { cacheHit: 0.006, cacheMiss: 0.3, salida: 1.2 },
  'deepseek-v4-pro': { cacheHit: 0.044, cacheMiss: 1.32, salida: 3.96 },
  mock: { cacheHit: 0, cacheMiss: 0, salida: 0 },
};

const aplicar = (p: Precio, uso: Uso) => (uso.cacheHit * p.cacheHit + uso.cacheMiss * p.cacheMiss + uso.salida * p.salida) / 1_000_000;

/** Costo por nombre de modelo (tabla conocida; un modelo «:free» cuesta 0; si no se conoce, tarifa de DeepSeek). */
export function costo(modelo: string, uso: Uso): number {
  if (/:free$/i.test(modelo)) return 0;
  const clave = Object.keys(PRECIOS).find((k) => modelo.toLowerCase().startsWith(k));
  return aplicar(PRECIOS[clave ?? 'deepseek-flash'], uso);
}

/**
 * Precio de un proveedor concreto. Con precios en .env se usan esos. Cuestan 0: los modelos locales
 * (Ollama, LM Studio), los «:free» de OpenRouter y Gemini (se asume su plan gratuito; si activas
 * facturación, pon sus precios en .env). OpenRouter además informa el costo real en cada respuesta.
 */
export function crearPrecio(c: { baseUrl: string; entrada?: number; cache?: number; salida?: number }): (modelo: string, uso: Uso) => number {
  if (c.entrada !== undefined || c.salida !== undefined) {
    const propio = { cacheMiss: c.entrada ?? 0, cacheHit: c.cache ?? c.entrada ?? 0, salida: c.salida ?? 0 };
    return (_m, uso) => aplicar(propio, uso);
  }
  if (/\/\/(localhost|127\.|0\.0\.0\.0|\[::1\]|host\.docker\.internal)/i.test(c.baseUrl)) return () => 0;
  if (/generativelanguage\.googleapis\.com/i.test(c.baseUrl)) return () => 0;
  return costo;
}
