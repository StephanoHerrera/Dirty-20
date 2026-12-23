import sharp from 'sharp';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import type { DB } from './db';
import { idCorto } from './auth';
import { TIPOS_IMAGEN, type Fichas, type Imagen, type TipoImagen } from '../shared/imagenes';
import { costo, type ProveedorLLM } from './llm';
import * as repo from './game/repo';

/* ---------- Archivos ---------- */

/** Comprueba el tipo real por los primeros bytes (no por la extensión ni el content-type). */
export function tipoReal(buf: Buffer): 'png' | 'jpeg' | 'webp' | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0x89 && buf.toString('ascii', 1, 4) === 'PNG') return 'png';
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpeg';
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'webp';
  return null;
}

export interface Procesada {
  grande: Buffer;
  mini: Buffer;
  paraIA: Buffer;
  ancho: number;
  alto: number;
}

/**
 * Convierte a WebP, reduce a 1600 px, crea miniatura y elimina metadatos
 * (sharp no copia EXIF/GPS salvo que se pida; antes se endereza según la orientación EXIF).
 */
export async function procesar(buf: Buffer): Promise<Procesada> {
  if (!tipoReal(buf)) throw new Error('Solo se aceptan imágenes PNG, JPG o WebP');
  const base = () => sharp(buf, { limitInputPixels: 50_000_000, animated: false }).rotate();
  try {
    const grande = await base().resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true }).webp({ quality: 82 }).toBuffer({ resolveWithObject: true });
    const mini = await base().resize({ width: 320, height: 320, fit: 'inside', withoutEnlargement: true }).webp({ quality: 70 }).toBuffer();
    const paraIA = await base().resize({ width: 768, height: 768, fit: 'inside', withoutEnlargement: true }).webp({ quality: 70 }).toBuffer();
    return { grande: grande.data, mini, paraIA, ancho: grande.info.width, alto: grande.info.height };
  } catch {
    throw new Error('La imagen está dañada o no se pudo leer');
  }
}

export const rutaImagen = (dataDir: string, campanaId: string, id: string, mini = false) =>
  join(dataDir, 'uploads', campanaId, `${id}${mini ? '-mini' : ''}.webp`);

export async function guardarArchivos(dataDir: string, campanaId: string, id: string, p: Procesada) {
  await mkdir(join(dataDir, 'uploads', campanaId), { recursive: true });
  await writeFile(rutaImagen(dataDir, campanaId, id), p.grande);
  await writeFile(rutaImagen(dataDir, campanaId, id, true), p.mini);
}

export async function borrarArchivos(dataDir: string, campanaId: string, id: string) {
  await rm(rutaImagen(dataDir, campanaId, id), { force: true });
  await rm(rutaImagen(dataDir, campanaId, id, true), { force: true });
}

/* ---------- Base de datos ---------- */

interface Fila {
  id: string;
  campana_id: string;
  subida_por: string;
  tipo: TipoImagen;
  nombre: string;
  descripcion: string;
  etiquetas_json: string;
  secreta: number;
  estado: 'describiendo' | 'lista';
  ancho: number;
  alto: number;
}

const aImagen = (f: Fila): Imagen & { campanaId: string } => ({
  id: f.id,
  campanaId: f.campana_id,
  subidaPor: f.subida_por,
  tipo: f.tipo,
  nombre: f.nombre,
  descripcion: f.descripcion,
  etiquetas: JSON.parse(f.etiquetas_json),
  secreta: !!f.secreta,
  estado: f.estado,
  ancho: f.ancho,
  alto: f.alto,
});

export function listarImagenes(db: DB, campanaId: string) {
  return (db.prepare('SELECT * FROM images WHERE campana_id = ? ORDER BY creada, rowid').all(campanaId) as unknown as Fila[]).map(aImagen);
}

export function obtenerImagen(db: DB, id: string) {
  const f = db.prepare('SELECT * FROM images WHERE id = ?').get(id) as unknown as Fila | undefined;
  return f ? aImagen(f) : undefined;
}

/** Las secretas solo las ven quien la subió y el DM (la IA), hasta que se revelan. */
export const visiblePara = (img: Imagen, jugadorId: string) => !img.secreta || img.subidaPor === jugadorId;

export function crearImagen(db: DB, campanaId: string, d: { subidaPor: string; tipo: TipoImagen; nombre: string; secreta: boolean; ancho: number; alto: number; estado: Imagen['estado'] }) {
  const id = idCorto(8);
  db.prepare('INSERT INTO images (id, campana_id, subida_por, tipo, nombre, secreta, estado, ancho, alto) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
    id,
    campanaId,
    d.subidaPor,
    d.tipo,
    d.nombre,
    d.secreta ? 1 : 0,
    d.estado,
    d.ancho,
    d.alto,
  );
  return obtenerImagen(db, id)!;
}

export function editarImagen(db: DB, id: string, c: Partial<Pick<Imagen, 'nombre' | 'tipo' | 'descripcion' | 'etiquetas' | 'secreta' | 'estado'>>) {
  const actual = obtenerImagen(db, id)!;
  const n = { ...actual, ...c };
  db.prepare('UPDATE images SET nombre = ?, tipo = ?, descripcion = ?, etiquetas_json = ?, secreta = ?, estado = ? WHERE id = ?').run(
    n.nombre,
    n.tipo,
    n.descripcion,
    JSON.stringify(n.etiquetas),
    n.secreta ? 1 : 0,
    n.estado,
    id,
  );
  return obtenerImagen(db, id)!;
}

export function borrarImagen(db: DB, id: string) {
  db.prepare('DELETE FROM images WHERE id = ?').run(id);
}

export function leerFichas(db: DB, campanaId: string): Fichas {
  const f = db.prepare('SELECT fichas_json FROM campaigns WHERE id = ?').get(campanaId) as { fichas_json: string } | undefined;
  return JSON.parse(f?.fichas_json ?? '{}');
}

export function guardarFichas(db: DB, campanaId: string, fichas: Fichas) {
  db.prepare('UPDATE campaigns SET fichas_json = ? WHERE id = ?').run(JSON.stringify(fichas), campanaId);
}

/* ---------- Descripción con IA (una sola vez por imagen) ---------- */

const Descripcion = z.object({
  nombre: z.string().trim().min(1).max(60),
  descripcion: z.string().trim().max(400),
  etiquetas: z.array(z.string().trim().min(1).max(24)).max(8).default([]),
  tipo: z.enum(TIPOS_IMAGEN).optional(),
});

/** Pide a la IA nombre, descripción y etiquetas. Devuelve null si no se pudo (nunca bloquea el juego). */
export async function describir(
  proveedor: ProveedorLLM,
  db: DB,
  campanaId: string,
  imagenIA: Buffer,
  tipoElegido: TipoImagen | null,
  maxUsdMes: number,
): Promise<z.infer<typeof Descripcion> | null> {
  if (repo.gastoMes(db) >= maxUsdMes) return null;
  try {
    const r = await proveedor.completar({
      json: true,
      maxTokens: 300,
      mensajes: [
        {
          role: 'system',
          content:
            'Describes imágenes para el DM de una partida de rol de fantasía. Respondes solo en JSON válido, en español de México, con esta forma: {"nombre": "nombre corto y evocador", "descripcion": "máximo 40 palabras útiles para narrar", "etiquetas": ["3 a 6 palabras clave"], "tipo": "personaje | mapa | objeto | lugar"}. "lugar" incluye criaturas y paisajes.',
        },
        {
          role: 'user',
          content: [
            { type: 'text', text: `Describe esta imagen en JSON.${tipoElegido ? ` El jugador dice que es de tipo "${tipoElegido}".` : ''}` },
            { type: 'image_url', image_url: { url: `data:image/webp;base64,${imagenIA.toString('base64')}` } },
          ],
        },
      ],
    });
    repo.registrarUso(db, campanaId, 'imagen', r.modelo, r.uso, r.usd ?? costo(r.modelo, r.uso));
    const json = r.contenido.trim().replace(/^```(?:json)?|```$/g, '');
    const d = Descripcion.safeParse(JSON.parse(json));
    return d.success ? d.data : null;
  } catch {
    return null;
  }
}
