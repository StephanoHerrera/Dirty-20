import { z } from 'zod';

/** Tipos de imagen de la biblioteca. "lugar" incluye lugares y criaturas. */
export const TIPOS_IMAGEN = ['personaje', 'mapa', 'objeto', 'lugar'] as const;
export type TipoImagen = (typeof TIPOS_IMAGEN)[number];
export const NOMBRE_TIPO_IMAGEN: Record<TipoImagen, string> = {
  personaje: 'Personaje',
  mapa: 'Mapa',
  objeto: 'Objeto',
  lugar: 'Lugar o criatura',
};

export const MAX_BYTES_IMAGEN = 8 * 1024 * 1024;

export interface Imagen {
  id: string;
  subidaPor: string;
  tipo: TipoImagen;
  nombre: string;
  descripcion: string;
  etiquetas: string[];
  secreta: boolean;
  estado: 'describiendo' | 'lista';
  ancho: number;
  alto: number;
}

export const EdicionImagen = z.object({
  nombre: z.string().trim().min(1, 'Ponle nombre').max(60).optional(),
  tipo: z.enum(TIPOS_IMAGEN).optional(),
  descripcion: z.string().trim().max(400).optional(),
  etiquetas: z.array(z.string().trim().min(1).max(24)).max(8).optional(),
  secreta: z.boolean().optional(),
});

/** Posición de una ficha sobre un mapa, de 0 a 1 respecto al ancho y alto. */
export const Ficha = z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) });
export type Fichas = Record<string, Record<string, z.infer<typeof Ficha>>>; // mapaId → fichaId → posición
