import type { Uso } from './tipos';

/**
 * Precios en dólares por millón de tokens. Se usa la tarifa de hora pico de DeepSeek
 * (la más cara) para que la estimación nunca se quede corta. Revisado el 22 dic 2026.
 */
const PRECIOS: Record<string, { cacheHit: number; cacheMiss: number; salida: number }> = {
  'deepseek-flash': { cacheHit: 0.006, cacheMiss: 0.3, salida: 1.2 },
  'deepseek-v4-pro': { cacheHit: 0.044, cacheMiss: 1.32, salida: 3.96 },
  mock: { cacheHit: 0, cacheMiss: 0, salida: 0 },
};

type Precio = { cacheHit: number; cacheMiss: number; salida: number };
let preciosPropios: Precio | null = null;

/**
 * Precios configurados en .env (LLM_PRECIO_*). Un modelo local (Ollama, LM Studio) cuesta 0.
 * Si no se configuran y el modelo no es conocido, se usa la tarifa de DeepSeek para no quedarse corto.
 */
export function configurarPrecios(c: { baseUrl: string; entrada?: number; cache?: number; salida?: number }) {
  const local = /\/\/(localhost|127\.|0\.0\.0\.0|\[::1\]|host\.docker\.internal)/i.test(c.baseUrl);
  if (c.entrada !== undefined || c.salida !== undefined) preciosPropios = { cacheMiss: c.entrada ?? 0, cacheHit: c.cache ?? c.entrada ?? 0, salida: c.salida ?? 0 };
  else preciosPropios = local ? { cacheHit: 0, cacheMiss: 0, salida: 0 } : null;
}

export function costo(modelo: string, uso: Uso): number {
  const clave = Object.keys(PRECIOS).find((k) => modelo.toLowerCase().startsWith(k));
  const p = clave === 'mock' ? PRECIOS.mock : (preciosPropios ?? PRECIOS[clave ?? 'deepseek-flash']);
  return (uso.cacheHit * p.cacheHit + uso.cacheMiss * p.cacheMiss + uso.salida * p.salida) / 1_000_000;
}
