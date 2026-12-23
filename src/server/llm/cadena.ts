import { ErrorLLM, type PeticionLLM, type ProveedorLLM, type RespuestaLLM } from './tipos';

export interface Eslabon {
  /** Nombre para los avisos: «principal», «respaldo», «salvavidas». */
  nombre: string;
  proveedor: ProveedorLLM;
}

/** Tras un límite de uso, una caída o una clave rechazada, ese proveedor descansa un rato. */
const DESCANSO_MS = 5 * 60_000;

/**
 * Cadena de proveedores: usa el primero que responda. Si uno falla (límite diario de un plan gratis,
 * caída, clave sin saldo), pasa al siguiente sin perder el turno y deja descansar al que falló
 * unos minutos para no hacer esperar a la mesa en cada llamada.
 */
export class ProveedorCadena implements ProveedorLLM {
  nombre = 'cadena';
  private descansaHasta = new Map<string, number>();
  constructor(
    private eslabones: Eslabon[],
    private ahora = () => Date.now(),
    private avisar: (msg: string) => void = (m) => console.warn(`[IA] ${m}`),
  ) {}

  async completar(p: PeticionLLM): Promise<RespuestaLLM> {
    const t = this.ahora();
    // Los que descansan van al final: si todos fallaron hace poco, igual se intenta.
    const orden = [...this.eslabones.filter((e) => (this.descansaHasta.get(e.nombre) ?? 0) <= t), ...this.eslabones.filter((e) => (this.descansaHasta.get(e.nombre) ?? 0) > t)];
    let ultimo: ErrorLLM | null = null;
    for (const [i, e] of orden.entries()) {
      try {
        const r = await e.proveedor.completar(p);
        this.descansaHasta.delete(e.nombre);
        return r;
      } catch (err) {
        if (!(err instanceof ErrorLLM)) throw err;
        ultimo = err;
        if (err.descansar) this.descansaHasta.set(e.nombre, this.ahora() + DESCANSO_MS);
        if (i < orden.length - 1) {
          this.avisar(`La IA ${e.nombre} falló (${err.message}); paso a la ${orden[i + 1].nombre}.`);
          // Lo que alcanzó a escribir la que falló se borra antes de que hable la siguiente.
          p.alReiniciar?.();
        }
      }
    }
    throw ultimo ?? new ErrorLLM('No hay ninguna IA configurada');
  }
}
