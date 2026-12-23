import type { DB } from '../db';
import type { Mensaje, ResultadoTirada, TipoMensaje } from '../../shared/types';
import { hashPin, idCorto } from '../auth';
import { Personaje } from '../../shared/personaje';

export const MAX_JUGADORES = 6;
const COLORES = ['#f59e0b', '#38bdf8', '#a3e635', '#f472b6', '#c084fc', '#fb923c'];

export interface Campana {
  id: string;
  nombre: string;
  anfitrion_id: string | null;
  invitacion: string;
}

export interface Jugador {
  id: string;
  campana_id: string;
  nombre: string;
  pin_hash: string;
  color: string;
  ausente: number;
}

export const normalizar = (s: string) =>
  s.trim().toLocaleLowerCase('es-MX').normalize('NFD').replace(/\p{M}/gu, '').replace(/\s+/g, ' ');

export function crearCampana(db: DB, nombre: string, jugador: string, pin: string) {
  const id = idCorto();
  const invitacion = idCorto(12);
  db.exec('BEGIN');
  try {
    db.prepare('INSERT INTO campaigns (id, nombre, invitacion) VALUES (?, ?, ?)').run(id, nombre, invitacion);
    const j = crearJugador(db, id, jugador, pin);
    db.prepare('UPDATE campaigns SET anfitrion_id = ? WHERE id = ?').run(j.id, id);
    db.exec('COMMIT');
    return { campana: obtenerCampana(db, id)!, jugador: j };
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

export function obtenerCampana(db: DB, id: string): Campana | undefined {
  return db.prepare('SELECT id, nombre, anfitrion_id, invitacion FROM campaigns WHERE id = ?').get(id) as unknown as Campana | undefined;
}

export function campanaPorInvitacion(db: DB, invitacion: string): Campana | undefined {
  return db.prepare('SELECT id, nombre, anfitrion_id, invitacion FROM campaigns WHERE invitacion = ?').get(invitacion) as unknown as
    | Campana
    | undefined;
}

export function listarJugadores(db: DB, campanaId: string): Jugador[] {
  return db.prepare('SELECT * FROM players WHERE campana_id = ? ORDER BY creado, rowid').all(campanaId) as unknown as Jugador[];
}

export function obtenerJugador(db: DB, id: string): Jugador | undefined {
  return db.prepare('SELECT * FROM players WHERE id = ?').get(id) as unknown as Jugador | undefined;
}

export function jugadorPorNombre(db: DB, campanaId: string, nombre: string): Jugador | undefined {
  return db.prepare('SELECT * FROM players WHERE campana_id = ? AND nombre_norm = ?').get(campanaId, normalizar(nombre)) as unknown as
    | Jugador
    | undefined;
}

export function crearJugador(db: DB, campanaId: string, nombre: string, pin: string): Jugador {
  const usados = listarJugadores(db, campanaId).map((j) => j.color);
  const color = COLORES.find((c) => !usados.includes(c)) ?? COLORES[usados.length % COLORES.length];
  const id = idCorto();
  db.prepare('INSERT INTO players (id, campana_id, nombre, nombre_norm, pin_hash, color) VALUES (?, ?, ?, ?, ?, ?)').run(
    id,
    campanaId,
    nombre.trim(),
    normalizar(nombre),
    hashPin(pin),
    color,
  );
  return obtenerJugador(db, id)!;
}

interface FilaMensaje {
  id: number;
  tipo: TipoMensaje;
  autor_id: string | null;
  autor: string;
  texto: string;
  datos_json: string | null;
  creado: string;
}

const aMensaje = (f: FilaMensaje): Mensaje => ({
  id: f.id,
  tipo: f.tipo,
  autorId: f.autor_id,
  autor: f.autor,
  texto: f.texto,
  creado: f.creado,
  ...(f.datos_json ? JSON.parse(f.datos_json) : {}),
});

export function agregarMensaje(
  db: DB,
  campanaId: string,
  m: { tipo: TipoMensaje; autorId: string | null; autor: string; texto: string; tirada?: ResultadoTirada },
): Mensaje {
  const datos = m.tirada ? JSON.stringify({ tirada: m.tirada }) : null;
  const r = db
    .prepare('INSERT INTO messages (campana_id, tipo, autor_id, autor, texto, datos_json) VALUES (?, ?, ?, ?, ?, ?)')
    .run(campanaId, m.tipo, m.autorId, m.autor, m.texto, datos);
  const fila = db.prepare('SELECT * FROM messages WHERE id = ?').get(Number(r.lastInsertRowid)) as unknown as FilaMensaje;
  return aMensaje(fila);
}

export function ultimosMensajes(db: DB, campanaId: string, limite = 200): Mensaje[] {
  const filas = db
    .prepare('SELECT * FROM messages WHERE campana_id = ? ORDER BY id DESC LIMIT ?')
    .all(campanaId, limite) as unknown as FilaMensaje[];
  return filas.reverse().map(aMensaje);
}

export function guardarTirada(db: DB, campanaId: string, jugadorId: string | null, t: ResultadoTirada) {
  db.prepare('INSERT INTO rolls (campana_id, jugador_id, formula, dados_json, total, pedida_por_dm) VALUES (?, ?, ?, ?, ?, ?)').run(
    campanaId,
    jugadorId,
    t.formula,
    JSON.stringify({ dados: t.dados, descartados: t.descartados }),
    t.total,
    t.pedidaPorDm ? 1 : 0,
  );
}

export interface FilaPersonaje {
  id: string;
  jugadorId: string;
  personaje: Personaje;
}

export function listarPersonajes(db: DB, campanaId: string): FilaPersonaje[] {
  const filas = db.prepare('SELECT id, jugador_id, datos_json FROM characters WHERE campana_id = ? ORDER BY rowid').all(campanaId) as unknown as {
    id: string;
    jugador_id: string;
    datos_json: string;
  }[];
  return filas.map((f) => ({ id: f.id, jugadorId: f.jugador_id, personaje: Personaje.parse(JSON.parse(f.datos_json)) }));
}

export function personajeDe(db: DB, campanaId: string, jugadorId: string): FilaPersonaje | undefined {
  return listarPersonajes(db, campanaId).find((p) => p.jugadorId === jugadorId);
}

export function guardarPersonaje(db: DB, campanaId: string, jugadorId: string, p: Personaje): FilaPersonaje {
  const id = personajeDe(db, campanaId, jugadorId)?.id ?? idCorto();
  db.prepare(
    `INSERT INTO characters (id, campana_id, jugador_id, datos_json) VALUES (?, ?, ?, ?)
     ON CONFLICT (campana_id, jugador_id) DO UPDATE SET datos_json = excluded.datos_json, actualizado = datetime('now')`,
  ).run(id, campanaId, jugadorId, JSON.stringify(p));
  return { id, jugadorId, personaje: p };
}
