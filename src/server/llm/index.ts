import type { Config } from '../config';
import { ProveedorMock } from './mock';
import { ProveedorOpenAI } from './openai';
import type { ProveedorLLM } from './tipos';

export * from './tipos';
export { costo } from './precios';
export { ProveedorMock } from './mock';

/** Elige el proveedor según .env. Cambiar de proveedor no toca el resto del código. */
export function crearProveedor(c: Config): ProveedorLLM {
  if (c.LLM_PROVIDER === 'mock') return new ProveedorMock(undefined, 25);
  if (!c.LLM_API_KEY) throw new Error('Falta LLM_API_KEY en .env (o usa LLM_PROVIDER=mock)');
  return new ProveedorOpenAI({
    baseUrl: c.LLM_BASE_URL,
    modelo: c.LLM_MODEL,
    clave: c.LLM_API_KEY,
    sinRazonamiento: /deepseek/i.test(c.LLM_BASE_URL),
  });
}
