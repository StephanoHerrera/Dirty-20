import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

/** PIN con scrypt y sal aleatoria: "sal:hash" en base64url. */
export function hashPin(pin: string): string {
  const sal = randomBytes(16);
  const hash = scryptSync(pin, sal, 32);
  return `${sal.toString('base64url')}:${hash.toString('base64url')}`;
}

export function verificarPin(pin: string, guardado: string): boolean {
  const [sal, hash] = guardado.split(':');
  if (!sal || !hash) return false;
  const esperado = Buffer.from(hash, 'base64url');
  const calculado = scryptSync(pin, Buffer.from(sal, 'base64url'), esperado.length);
  return timingSafeEqual(esperado, calculado);
}

export function compararSeguro(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

/** Limita intentos fallidos por clave en una ventana de tiempo. Vive en memoria. */
export class LimiteIntentos {
  private fallos = new Map<string, number[]>();
  constructor(
    private max = 5,
    private ventanaMs = 15 * 60_000,
    private ahora: () => number = Date.now,
  ) {}

  private recientes(clave: string): number[] {
    const corte = this.ahora() - this.ventanaMs;
    const lista = (this.fallos.get(clave) ?? []).filter((t) => t > corte);
    if (lista.length) this.fallos.set(clave, lista);
    else this.fallos.delete(clave);
    return lista;
  }

  bloqueado(clave: string): boolean {
    return this.recientes(clave).length >= this.max;
  }

  /** Minutos que faltan para poder reintentar. */
  minutosRestantes(clave: string): number {
    const lista = this.recientes(clave);
    if (lista.length < this.max) return 0;
    return Math.ceil((lista[0] + this.ventanaMs - this.ahora()) / 60_000);
  }

  fallo(clave: string) {
    this.fallos.set(clave, [...this.recientes(clave), this.ahora()]);
  }

  limpiar(clave: string) {
    this.fallos.delete(clave);
  }
}

export function idCorto(bytes = 6): string {
  return randomBytes(bytes).toString('base64url');
}
