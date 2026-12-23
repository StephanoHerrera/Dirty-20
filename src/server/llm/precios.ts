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

export function costo(modelo: string, uso: Uso): number {
  const clave = Object.keys(PRECIOS).find((k) => modelo.toLowerCase().startsWith(k)) ?? 'deepseek-flash';
  const p = PRECIOS[clave];
  return (uso.cacheHit * p.cacheHit + uso.cacheMiss * p.cacheMiss + uso.salida * p.salida) / 1_000_000;
}
