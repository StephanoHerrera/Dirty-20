import type { DB } from '../db';
import type { Mensaje, ResultadoTirada, TipoMensaje } from '../../shared/types';
import { hashPin, idCorto } from '../auth';
import { Personaje } from '../../shared/personaje';
import { EstadoJuego, type Tono } from '../../shared/juego';

const COLORES = ['#f59e0b', '#38bdf8', '#a3e635', '#f472b6', '#c084fc', '#fb923c', '#2dd4bf', '#f87171', '#facc15', '#818cf8', '#4ade80', '#e879f9'];

export interface Campana {
  id: string;
  nombre: string;
  anfitrion_id: string | null;
  invitacion: string;
  tono: Tono;
  pausada: number;
  resumen: string;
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

export function crearCampana(
  db: DB,
  nombre: string,
  jugador: string,
  pin: string,
  extra: { tono?: Tono; aventura?: unknown; rapida?: boolean } = {},
) {
  const id = idCorto();
  const invitacion = idCorto(12);
  const estado = EstadoJuego.parse({ rapida: !!extra.rapida });
  db.exec('BEGIN');
  try {
    db.prepare('INSERT INTO campaigns (id, nombre, invitacion, tono, aventura_json, estado_json) VALUES (?, ?, ?, ?, ?, ?)').run(
      id,
      nombre,
      invitacion,
      extra.tono ?? 'heroico',
      extra.aventura ? JSON.stringify(extra.aventura) : null,
      JSON.stringify(estado),
    );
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
  return db.prepare('SELECT id, nombre, anfitrion_id, invitacion, tono, pausada, resumen FROM campaigns WHERE id = ?').get(id) as unknown as Campana | undefined;
}

export function campanaPorInvitacion(db: DB, invitacion: string): Campana | undefined {
  return db.prepare('SELECT id, nombre, anfitrion_id, invitacion, tono, pausada, resumen FROM campaigns WHERE invitacion = ?').get(invitacion) as unknown as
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
  m: { tipo: TipoMensaje; autorId: string | null; autor: string; texto: string; tirada?: ResultadoTirada; extra?: Record<string, unknown> },
): Mensaje {
  const obj = { ...(m.tirada ? { tirada: m.tirada } : {}), ...(m.extra ?? {}) };
  const datos = Object.keys(obj).length ? JSON.stringify(obj) : null;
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

/* ---------- Estado de juego ---------- */

export function leerEstado(db: DB, campanaId: string): EstadoJuego {
  const f = db.prepare('SELECT estado_json FROM campaigns WHERE id = ?').get(campanaId) as { estado_json: string } | undefined;
  return EstadoJuego.parse(JSON.parse(f?.estado_json ?? '{}'));
}

export function guardarEstado(db: DB, campanaId: string, e: EstadoJuego) {
  db.prepare('UPDATE campaigns SET estado_json = ? WHERE id = ?').run(JSON.stringify(e), campanaId);
}

export function leerAventura(db: DB, campanaId: string): unknown {
  const f = db.prepare('SELECT aventura_json FROM campaigns WHERE id = ?').get(campanaId) as { aventura_json: string | null } | undefined;
  return f?.aventura_json ? JSON.parse(f.aventura_json) : null;
}

export function guardarResumen(db: DB, campanaId: string, resumen: string) {
  db.prepare('UPDATE campaigns SET resumen = ? WHERE id = ?').run(resumen, campanaId);
}

export function ponerPausa(db: DB, campanaId: string, pausada: boolean) {
  db.prepare('UPDATE campaigns SET pausada = ? WHERE id = ?').run(pausada ? 1 : 0, campanaId);
}

export function marcarAusente(db: DB, jugadorId: string, ausente: boolean) {
  db.prepare('UPDATE players SET ausente = ? WHERE id = ?').run(ausente ? 1 : 0, jugadorId);
}

export function mensajesDesde(db: DB, campanaId: string, desdeId: number): Mensaje[] {
  const filas = db.prepare('SELECT * FROM messages WHERE campana_id = ? AND id > ? ORDER BY id').all(campanaId, desdeId) as unknown as FilaMensaje[];
  return filas.map(aMensaje);
}

export function ultimoMensajeId(db: DB, campanaId: string): number {
  return (db.prepare('SELECT COALESCE(MAX(id), 0) AS n FROM messages WHERE campana_id = ?').get(campanaId) as { n: number }).n;
}

/* ---------- Turnos (para deshacer) ---------- */

export interface Instantanea {
  estado: EstadoJuego;
  personajes: FilaPersonaje[];
  resumen: string;
}

export function guardarTurno(db: DB, campanaId: string, entrada: unknown, snap: Instantanea, mensajeDesde: number) {
  db.prepare('INSERT INTO turns (campana_id, entrada_json, snapshot_json, mensaje_desde) VALUES (?, ?, ?, ?)').run(
    campanaId,
    JSON.stringify(entrada),
    JSON.stringify(snap),
    mensajeDesde,
  );
  // Solo se guardan los últimos 20 turnos.
  db.prepare('DELETE FROM turns WHERE campana_id = ? AND id NOT IN (SELECT id FROM turns WHERE campana_id = ? ORDER BY id DESC LIMIT 20)').run(campanaId, campanaId);
}

export function ultimoTurno(db: DB, campanaId: string) {
  const f = db.prepare('SELECT * FROM turns WHERE campana_id = ? ORDER BY id DESC LIMIT 1').get(campanaId) as
    | { id: number; entrada_json: string; snapshot_json: string; mensaje_desde: number }
    | undefined;
  return f ? { id: f.id, entrada: JSON.parse(f.entrada_json), snap: JSON.parse(f.snapshot_json) as Instantanea, mensajeDesde: f.mensaje_desde } : undefined;
}

export function restaurarTurno(db: DB, campanaId: string, t: NonNullable<ReturnType<typeof ultimoTurno>>) {
  db.exec('BEGIN');
  try {
    guardarEstado(db, campanaId, t.snap.estado);
    guardarResumen(db, campanaId, t.snap.resumen);
    db.prepare('DELETE FROM characters WHERE campana_id = ?').run(campanaId);
    for (const p of t.snap.personajes) {
      db.prepare('INSERT INTO characters (id, campana_id, jugador_id, datos_json) VALUES (?, ?, ?, ?)').run(p.id, campanaId, p.jugadorId, JSON.stringify(p.personaje));
    }
    db.prepare('DELETE FROM messages WHERE campana_id = ? AND id > ?').run(campanaId, t.mensajeDesde);
    db.prepare('DELETE FROM turns WHERE id = ?').run(t.id);
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

/* ---------- Gasto de IA ---------- */

export function registrarUso(db: DB, campanaId: string | null, tipo: string, modelo: string, u: { cacheHit: number; cacheMiss: number; salida: number }, usd: number) {
  db.prepare('INSERT INTO llm_usage (campana_id, tipo, modelo, cache_hit, cache_miss, salida, usd) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
    campanaId,
    tipo,
    modelo,
    u.cacheHit,
    u.cacheMiss,
    u.salida,
    usd,
  );
}

export function gastoMes(db: DB): number {
  return (db.prepare("SELECT COALESCE(SUM(usd), 0) AS s FROM llm_usage WHERE strftime('%Y-%m', creado) = strftime('%Y-%m', 'now')").get() as { s: number }).s;
}

export function gastoCampana(db: DB, campanaId: string): number {
  return (db.prepare('SELECT COALESCE(SUM(usd), 0) AS s FROM llm_usage WHERE campana_id = ?').get(campanaId) as { s: number }).s;
}
