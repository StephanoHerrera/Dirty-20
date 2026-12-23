import molino from '../../../content/aventuras/molino.json';

export interface Aventura {
  id: string;
  titulo: string;
  sinopsis: string;
  duracion: string;
  escenas: { id: string; nombre: string; encuentros: { monstruos: { id: string; cantidad: number }[] }[] }[];
  [k: string]: unknown;
}

export const AVENTURAS = [molino] as unknown as Aventura[];
export const aventuraPorId = new Map(AVENTURAS.map((a) => [a.id, a]));
