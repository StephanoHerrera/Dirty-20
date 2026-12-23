import type { Config } from '../config';
import { ProveedorMock } from './mock';
import { ProveedorOpenAI } from './openai';
import type { ProveedorLLM } from './tipos';
import { configurarPrecios } from './precios';

export * from './tipos';
export { costo } from './precios';
export { ProveedorMock } from './mock';

/** Elige el proveedor según .env. Cambiar de proveedor no toca el resto del código. */
export function crearProveedor(c: Config): ProveedorLLM {
  if (c.LLM_PROVIDER === 'mock') return new ProveedorMock(undefined, 25);
  configurarPrecios({ baseUrl: c.LLM_BASE_URL, entrada: c.LLM_PRECIO_ENTRADA, cache: c.LLM_PRECIO_CACHE, salida: c.LLM_PRECIO_SALIDA });
  const local = /\/\/(localhost|127\.|0\.0\.0\.0|host\.docker\.internal)/i.test(c.LLM_BASE_URL);
  // Los modelos locales (Ollama, LM Studio) no necesitan clave.
  if (!c.LLM_API_KEY && !local) throw new Error('Falta LLM_API_KEY en .env (o usa LLM_PROVIDER=mock, o un modelo local)');
  return new ProveedorOpenAI({
    baseUrl: c.LLM_BASE_URL,
    modelo: c.LLM_MODEL,
    clave: c.LLM_API_KEY || 'local',
    sinRazonamiento: /deepseek/i.test(c.LLM_BASE_URL),
  });
}
