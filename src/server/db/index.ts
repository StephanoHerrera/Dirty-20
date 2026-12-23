import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

export type DB = DatabaseSync;

/** Cada migración se aplica una sola vez, en orden (PRAGMA user_version). */
const MIGRACIONES: string[] = [
  `
  CREATE TABLE meta (clave TEXT PRIMARY KEY, valor TEXT NOT NULL);
  CREATE TABLE campaigns (
    id TEXT PRIMARY KEY,
    nombre TEXT NOT NULL,
    tono TEXT NOT NULL DEFAULT 'heroico',
    anfitrion_id TEXT,
    invitacion TEXT NOT NULL UNIQUE,
    aventura_json TEXT,
    estado_json TEXT NOT NULL DEFAULT '{}',
    resumen TEXT NOT NULL DEFAULT '',
    pausada INTEGER NOT NULL DEFAULT 0,
    creada TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE players (
    id TEXT PRIMARY KEY,
    campana_id TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
    nombre TEXT NOT NULL,
    nombre_norm TEXT NOT NULL,
    pin_hash TEXT NOT NULL,
    color TEXT NOT NULL,
    ausente INTEGER NOT NULL DEFAULT 0,
    creado TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (campana_id, nombre_norm)
  );
  CREATE TABLE messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    campana_id TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
    turno_id INTEGER,
    tipo TEXT NOT NULL,
    autor_id TEXT,
    autor TEXT NOT NULL,
    texto TEXT NOT NULL,
    datos_json TEXT,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX messages_campana ON messages (campana_id, id);
  CREATE TABLE rolls (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    campana_id TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
    jugador_id TEXT,
    formula TEXT NOT NULL,
    dados_json TEXT NOT NULL,
    total INTEGER NOT NULL,
    cd INTEGER,
    exito INTEGER,
    pedida_por_dm INTEGER NOT NULL DEFAULT 0,
    creada TEXT NOT NULL DEFAULT (datetime('now'))
  );
  `,
  `
  CREATE TABLE characters (
    id TEXT PRIMARY KEY,
    campana_id TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
    jugador_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    datos_json TEXT NOT NULL,
    actualizado TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (campana_id, jugador_id)
  );
  `,
  `
  CREATE TABLE turns (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    campana_id TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
    entrada_json TEXT NOT NULL,
    snapshot_json TEXT NOT NULL,
    mensaje_desde INTEGER NOT NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE llm_usage (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    campana_id TEXT,
    tipo TEXT NOT NULL,
    modelo TEXT NOT NULL,
    cache_hit INTEGER NOT NULL,
    cache_miss INTEGER NOT NULL,
    salida INTEGER NOT NULL,
    usd REAL NOT NULL,
    creado TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX llm_usage_fecha ON llm_usage (creado);
  `,
  `
  CREATE TABLE images (
    id TEXT PRIMARY KEY,
    campana_id TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
    subida_por TEXT NOT NULL,
    tipo TEXT NOT NULL,
    nombre TEXT NOT NULL,
    descripcion TEXT NOT NULL DEFAULT '',
    etiquetas_json TEXT NOT NULL DEFAULT '[]',
    secreta INTEGER NOT NULL DEFAULT 0,
    estado TEXT NOT NULL DEFAULT 'lista',
    ancho INTEGER NOT NULL,
    alto INTEGER NOT NULL,
    creada TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX images_campana ON images (campana_id);
  ALTER TABLE campaigns ADD COLUMN fichas_json TEXT NOT NULL DEFAULT '{}';
  `,
];

export function abrirDB(ruta: string): DB {
  if (ruta !== ':memory:') mkdirSync(dirname(ruta), { recursive: true });
  const db = new DatabaseSync(ruta);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 3000;');
  const version = (db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version;
  for (let v = version; v < MIGRACIONES.length; v++) {
    db.exec('BEGIN');
    try {
      db.exec(MIGRACIONES[v]);
      db.exec(`PRAGMA user_version = ${v + 1}`);
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  }
  return db;
}

export function leerMeta(db: DB, clave: string): string | undefined {
  return (db.prepare('SELECT valor FROM meta WHERE clave = ?').get(clave) as { valor: string } | undefined)?.valor;
}

export function guardarMeta(db: DB, clave: string, valor: string) {
  db.prepare('INSERT INTO meta (clave, valor) VALUES (?, ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor').run(clave, valor);
}
