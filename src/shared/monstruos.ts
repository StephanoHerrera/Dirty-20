/** Monstruos del SRD (solo los usa el servidor; se separan para no inflar el cliente). */
import monstruosJson from '../../content/monstruos.json';
import type { Monstruo } from './contenido';

export const MONSTRUOS = monstruosJson as unknown as Monstruo[];
export const monstruoPorId = new Map(MONSTRUOS.map((m) => [m.id, m]));
