import Fastify, { type FastifyReply, type FastifyRequest } from 'fastify';
import cookie from '@fastify/cookie';
import { randomBytes } from 'node:crypto';
import { mkdir, readFile, rename } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { Server } from 'socket.io';
import { z } from 'zod';
import { Personaje, XP_POR_NIVEL, nivelPorXp, prepararPersonaje, validarPersonaje } from '../shared/personaje';
import type { TiradaCaracteristica } from '../shared/types';
import pregenerados from '../../content/pregenerados.json';

const PREGENERADOS = pregenerados as { id: string; resumen: string; personaje: Record<string, unknown> }[];
import type { Config } from './config';
import { guardarMeta, leerMeta, type DB } from './db';
import { compararSeguro, LimiteIntentos, verificarPin } from './auth';
import { AccesoBody, CrearCampanaBody, EntrarBody } from '../shared/schemas';
import * as repo from './game/repo';
import { Salas, azarCrypto } from './game/sala';
import type { Azar } from '../shared/dice';
import { MotorDM } from './dm/motor';
import { AVENTURAS, aventuraDeBosquejo, aventuraPorId, generarAventura, type Aventura } from './dm/aventuras';
import { crearProveedor, type ProveedorLLM } from './llm';
import * as img from './imagenes';
import { EdicionImagen, MAX_BYTES_IMAGEN, TIPOS_IMAGEN, type TipoImagen } from '../shared/imagenes';
import { createReadStream } from 'node:fs';
import { readFile as leerArchivo } from 'node:fs/promises';
import { zipSync, strToU8 } from 'fflate';

export interface OpcionesApp {
  config: Config;
  db: DB;
  /** 'vite' en desarrollo, 'estatico' en producción, 'ninguno' en pruebas. */
  cliente: 'vite' | 'estatico' | 'ninguno';
  /** Carpeta de la página ya construida. Por defecto, dist/client. */
  dist?: string;
  azar?: Azar;
  logger?: boolean | { level: string };
  /** Proveedor de IA (en pruebas, uno simulado). Por defecto, según .env. */
  proveedor?: ProveedorLLM;
}

const UN_ANO = 60 * 60 * 24 * 365;
/**
 * ¿La petición viene de la PC donde corre la mesa? Lo que llega por internet (Tailscale Funnel,
 * Cloudflare) también entra por 127.0.0.1, pero el túnel le pone sus marcas; lo de la red Wi-Fi
 * llega con otra IP. Solo desde esta PC se permiten acciones como borrar todas las partidas.
 */
export function esDesdeEstaPC(req: FastifyRequest): boolean {
  const ip = req.socket.remoteAddress ?? '';
  const h = req.headers;
  const marcas = ['x-forwarded-for', 'forwarded', 'tailscale-funnel-request', 'cf-connecting-ip', 'x-real-ip'];
  return /^(127\.|::1$|::ffff:127\.)/.test(ip) && !marcas.some((m) => h[m] !== undefined);
}

const COOKIE = { path: '/', httpOnly: true, sameSite: 'lax' as const, signed: true, maxAge: UN_ANO };
const cookieJugador = (campanaId: string) => `j_${campanaId}`;

class ErrorHttp extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

function validar<T extends z.ZodType>(esquema: T, datos: unknown): z.infer<T> {
  const r = esquema.safeParse(datos);
  if (!r.success) throw new ErrorHttp(400, r.error.issues[0].message);
  return r.data;
}

export async function crearApp(op: OpcionesApp) {
  const { db, config } = op;
  let secreto = leerMeta(db, 'secreto_cookies');
  if (!secreto) {
    secreto = randomBytes(32).toString('base64url');
    guardarMeta(db, 'secreto_cookies', secreto);
  }

  // trustProxy: detrás de Cloudflare Tunnel todas las peticiones llegan desde 127.0.0.1.
  const app = Fastify({ logger: op.logger ?? false, trustProxy: true, bodyLimit: 1024 * 1024 });
  await app.register(cookie, { secret: secreto });

  const io = new Server(app.server, {
    // Deja pasar el WebSocket de recarga en caliente de Vite.
    destroyUpgrade: false,
    maxHttpBufferSize: 1e6,
  });
  const azar = op.azar ?? azarCrypto;
  const salas = new Salas(io, db, azar, config.MAX_USD_MES, config.URL_PUBLICA?.replace(/\/+$/, ''));
  const proveedor = op.proveedor ?? crearProveedor(config);
  const motor = new MotorDM(db, salas, proveedor, {
    maxUsdMes: config.MAX_USD_MES,
    azar,
    imagenes: (campanaId) => img.listarImagenes(db, campanaId).map((i) => ({ id: i.id, nombre: i.nombre, tipo: i.tipo, descripcion: i.descripcion, secreta: i.secreta })),
    revelar: (campanaId, id) => {
      img.editarImagen(db, id, { secreta: false });
      salas.avisarImagenes(campanaId);
    },
  });
  salas.motor = motor;
  const limite = new LimiteIntentos(5, 15 * 60_000);
  const limiteAcceso = new LimiteIntentos(10, 15 * 60_000);

  const leerFirmada = (valor: string | undefined): string | null => {
    if (!valor) return null;
    const r = app.unsignCookie(valor);
    return r.valid ? r.value : null;
  };
  const tieneAcceso = (req: FastifyRequest) => leerFirmada(req.cookies.acceso) === 'ok';
  const jugadorDe = (req: FastifyRequest, campanaId: string) => leerFirmada(req.cookies[cookieJugador(campanaId)]);

  app.setErrorHandler((err: Error & { statusCode?: number }, _req, reply) => {
    if (err instanceof ErrorHttp) return reply.status(err.status).send({ error: err.message });
    if (err.statusCode === 413) return reply.status(413).send({ error: 'La imagen pesa más de 8 MB' });
    if (err.statusCode === 415) return reply.status(415).send({ error: 'Solo se aceptan imágenes PNG, JPG o WebP' });
    if (err.statusCode && err.statusCode < 500) return reply.status(err.statusCode).send({ error: err.message });
    app.log.error(err);
    return reply.status(500).send({ error: 'Algo falló en el servidor' });
  });

  // Todo /api excepto el acceso requiere la contraseña general.
  app.addHook('onRequest', async (req) => {
    const url = req.url.split('?')[0];
    if (url.startsWith('/api/') && url !== '/api/sesion' && url !== '/api/acceso' && !tieneAcceso(req)) {
      throw new ErrorHttp(401, 'Falta la contraseña del sitio');
    }
  });

  app.get('/api/sesion', async (req) => ({ acceso: tieneAcceso(req), local: esDesdeEstaPC(req) }));

  app.post('/api/acceso', async (req, reply) => {
    const { password } = validar(AccesoBody, req.body);
    const clave = `acceso:${req.ip}`;
    if (limiteAcceso.bloqueado(clave)) {
      throw new ErrorHttp(429, `Demasiados intentos. Espera ${limiteAcceso.minutosRestantes(clave)} min.`);
    }
    if (!compararSeguro(password, config.APP_PASSWORD)) {
      limiteAcceso.fallo(clave);
      throw new ErrorHttp(401, 'Contraseña incorrecta');
    }
    limiteAcceso.limpiar(clave);
    reply.setCookie('acceso', 'ok', COOKIE);
    return { ok: true };
  });

  app.get('/api/aventuras', async () => ({
    aventuras: AVENTURAS.map((a) => ({ id: a.id, titulo: a.titulo, sinopsis: a.sinopsis, duracion: a.duracion })),
  }));

  /** En una partida rápida, cada jugador recibe un pregenerado libre. */
  const asignarPregenerado = (campanaId: string, jugadorId: string) => {
    const usados = new Set(repo.listarPersonajes(db, campanaId).map((p) => p.personaje.nombre));
    const libres = PREGENERADOS.filter((p) => !usados.has(p.personaje.nombre as string));
    const pre = libres[Math.floor(Math.random() * libres.length)];
    if (pre) repo.guardarPersonaje(db, campanaId, jugadorId, prepararPersonaje(Personaje.parse({ ...pre.personaje, estado: undefined })));
  };

  /** Revisa un personaje traído de «Mis personajes» antes de crear nada (sin estado ni retrato de otra mesa). */
  const revisarTraido = (datos: unknown) => {
    if (datos === undefined) return undefined;
    const r = Personaje.safeParse(datos);
    if (!r.success) throw new ErrorHttp(400, 'Ese personaje no es válido: edítalo en Mis personajes');
    const errores = validarPersonaje(r.data);
    if (errores.length) throw new ErrorHttp(400, `Tu personaje tiene un problema: ${errores[0]}`);
    // Lo que trae de otra parte no cuenta: empieza con la experiencia mínima de su nivel.
    return { ...r.data, xp: r.data.nivel > 1 ? XP_POR_NIVEL[r.data.nivel - 1] : 0, estado: undefined, identidad: { ...r.data.identidad, imagen: undefined } };
  };

  app.post('/api/campanas', async (req, reply) => {
    const datos = validar(CrearCampanaBody, req.body);
    const traido = revisarTraido(datos.personaje);
    const aventuraId = datos.rapida ? 'molino' : datos.aventura;
    let aventura: Aventura | Record<string, string> | undefined = aventuraId ? aventuraPorId.get(aventuraId) : undefined;
    if (aventuraId && !aventura) throw new ErrorHttp(400, 'Esa aventura no existe');
    if (!datos.rapida && datos.bosquejo) aventura = await aventuraDeBosquejo(proveedor, db, datos.bosquejo, datos.tono, config.MAX_USD_MES);
    else if (!datos.rapida && datos.idea) {
      try {
        aventura = await generarAventura(proveedor, db, datos.idea, datos.tono, config.MAX_USD_MES);
      } catch (e) {
        throw new ErrorHttp(502, (e as Error).message);
      }
    }
    const { campana, jugador } = repo.crearCampana(db, datos.nombre, datos.jugador, datos.pin, { tono: datos.tono, aventura, rapida: datos.rapida });
    if (traido) guardar(campana.id, jugador.id, traido);
    else if (datos.rapida) asignarPregenerado(campana.id, jugador.id);
    reply.setCookie(cookieJugador(campana.id), jugador.id, COOKIE);
    return { id: campana.id, nombre: campana.nombre, invitacion: campana.invitacion };
  });

  /**
   * Borra todas las partidas (jugadores, chat, personajes, imágenes). Solo desde la PC de la mesa.
   * Antes deja un respaldo en data/respaldos por si fue un error. El gasto de IA del mes se conserva,
   * para que el tope mensual siga contando.
   */
  app.post('/api/admin/borrar-todo', async (req) => {
    if (!esDesdeEstaPC(req)) throw new ErrorHttp(403, 'Esto solo se puede hacer desde la PC donde está abierta la mesa');
    validar(z.object({ confirmar: z.literal(true) }), req.body);
    const sello = new Date().toISOString().replace(/[:.]/g, '-');
    const carpeta = join(config.DATA_DIR, 'respaldos', sello);
    await mkdir(carpeta, { recursive: true });
    db.exec(`VACUUM INTO '${join(carpeta, 'mesa.db').replace(/'/g, "''")}'`);
    const subidas = join(config.DATA_DIR, 'uploads');
    if (existsSync(subidas)) await rename(subidas, join(carpeta, 'uploads'));
    salas.cerrarTodas('El anfitrión borró todas las partidas. Vuelve al inicio para empezar una nueva.');
    const { n } = db.prepare('SELECT COUNT(*) AS n FROM campaigns').get() as { n: number };
    db.exec('DELETE FROM campaigns'); // jugadores, mensajes, tiradas, personajes, turnos e imágenes se van en cascada
    return { borradas: n, respaldo: carpeta };
  });

  // Quien ya pasó la contraseña del sitio es de confianza: ve las mesas en juego y puede unirse.
  app.get('/api/mesas', async () => ({ mesas: salas.mesasAbiertas() }));

  app.get('/api/invitacion/:token', async (req) => {
    const { token } = req.params as { token: string };
    const c = repo.campanaPorInvitacion(db, token);
    if (!c) throw new ErrorHttp(404, 'Esta invitación no existe');
    return { id: c.id, nombre: c.nombre };
  });

  app.get('/api/campanas/:id', async (req) => {
    const { id } = req.params as { id: string };
    const c = repo.obtenerCampana(db, id);
    if (!c) throw new ErrorHttp(404, 'Esta campaña no existe');
    const yo = jugadorDe(req, id);
    const jugadores = repo.listarJugadores(db, id);
    return {
      id: c.id,
      nombre: c.nombre,
      jugadores: jugadores.map((j) => j.nombre),
      yo: yo && jugadores.some((j) => j.id === yo) ? yo : null,
    };
  });

  app.post('/api/campanas/:id/entrar', async (req, reply) => {
    const { id } = req.params as { id: string };
    const datos = validar(EntrarBody, req.body);
    const c = repo.obtenerCampana(db, id);
    if (!c) throw new ErrorHttp(404, 'Esta campaña no existe');
    const traido = revisarTraido(datos.personaje);

    const existente = repo.jugadorPorNombre(db, id, datos.nombre);
    if (existente) {
      const claves = [`pin:${id}:${existente.id}`, `pin-ip:${req.ip}`];
      const bloqueada = claves.find((k) => limite.bloqueado(k));
      if (bloqueada) throw new ErrorHttp(429, `Demasiados intentos. Espera ${limite.minutosRestantes(bloqueada)} min.`);
      if (!verificarPin(datos.pin, existente.pin_hash)) {
        claves.forEach((k) => limite.fallo(k));
        throw new ErrorHttp(401, 'PIN incorrecto');
      }
      limite.limpiar(claves[0]);
      reply.setCookie(cookieJugador(id), existente.id, COOKIE);
      // Si vuelve sin personaje (por ejemplo, la primera vez no eligió), puede traer uno ahora. Si ya tiene, se queda con el suyo.
      if (traido && !repo.personajeDe(db, id, existente.id)) {
        const fila = guardar(id, existente.id, traido);
        salas.sistema(id, `${existente.nombre} se presenta como ${fila.personaje.nombre}.`);
      }
      return { jugadorId: existente.id, nuevo: false };
    }

    // Jugador nuevo: solo con el enlace de invitación.
    if (!datos.invitacion || !compararSeguro(datos.invitacion, c.invitacion)) {
      throw new ErrorHttp(403, 'No hay nadie con ese nombre. Para unirte por primera vez usa el enlace de invitación.');
    }
    if (repo.listarJugadores(db, id).length >= config.MAX_JUGADORES) {
      throw new ErrorHttp(409, `La mesa ya está llena (${config.MAX_JUGADORES} jugadores)`);
    }
    const j = repo.crearJugador(db, id, datos.nombre, datos.pin);
    reply.setCookie(cookieJugador(id), j.id, COOKIE);
    salas.sistema(id, `${j.nombre} se unió a la mesa.`);
    if (traido) {
      const fila = guardar(id, j.id, traido);
      salas.sistema(id, `${j.nombre} se presenta como ${fila.personaje.nombre}.`);
    } else if (repo.leerEstado(db, id).rapida) {
      asignarPregenerado(id, j.id);
      salas.avisarPersonajes(id);
    }
    salas.avisarJugadores(id);
    return { jugadorId: j.id, nuevo: true };
  });

  /* ---------- Personajes ---------- */

  const exigirJugador = (req: FastifyRequest) => {
    const { id } = req.params as { id: string };
    const jugadorId = jugadorDe(req, id);
    const j = jugadorId ? repo.obtenerJugador(db, jugadorId) : undefined;
    if (!j || j.campana_id !== id) throw new ErrorHttp(401, 'Entra a la campaña con tu nombre y PIN');
    return { campanaId: id, jugador: j };
  };

  const guardar = (campanaId: string, jugadorId: string, datos: unknown) => {
    const r = Personaje.safeParse(datos);
    if (!r.success) throw new ErrorHttp(400, `Personaje inválido: ${r.error.issues[0].path.join('.')} ${r.error.issues[0].message}`);
    const errores = validarPersonaje(r.data);
    if (errores.length) throw new ErrorHttp(400, errores.join('. '));
    // Un retrato de otra campaña (por ejemplo, al importar) se descarta.
    const retrato = r.data.identidad.imagen;
    if (retrato && img.obtenerImagen(db, retrato)?.campanaId !== campanaId) r.data.identidad.imagen = undefined;
    const anterior = repo.personajeDe(db, campanaId, jugadorId)?.personaje;
    // La experiencia la lleva el servidor: el jugador no puede cambiarla, y solo sube de nivel si le alcanza.
    if (anterior) r.data.xp = anterior.xp;
    const maximo = Math.max(nivelPorXp(r.data.xp), anterior?.nivel ?? 1);
    if (r.data.nivel > maximo) throw new ErrorHttp(400, `Con ${r.data.xp} PX solo puedes llegar a nivel ${maximo}`);
    // El estado (vida, condiciones, espacios) lo manda el servidor: se ignora el que envía el navegador.
    const fila = repo.guardarPersonaje(db, campanaId, jugadorId, prepararPersonaje({ ...r.data, estado: undefined }, anterior));
    salas.avisarPersonajes(campanaId);
    return fila;
  };

  app.get('/api/campanas/:id/personaje', async (req) => {
    const { campanaId, jugador } = exigirJugador(req);
    return { personaje: repo.personajeDe(db, campanaId, jugador.id)?.personaje ?? null };
  });

  app.put('/api/campanas/:id/personaje', async (req) => {
    const { campanaId, jugador } = exigirJugador(req);
    const nuevo = !repo.personajeDe(db, campanaId, jugador.id);
    const fila = guardar(campanaId, jugador.id, (req.body as { personaje?: unknown })?.personaje);
    if (nuevo) salas.sistema(campanaId, `${jugador.nombre} se presenta como ${fila.personaje.nombre}.`);
    return fila;
  });

  app.post('/api/campanas/:id/personaje/pregenerado', async (req) => {
    const { campanaId, jugador } = exigirJugador(req);
    const { id } = validar(z.object({ id: z.string().max(30) }), req.body);
    const pre = PREGENERADOS.find((p) => p.id === id);
    if (!pre) throw new ErrorHttp(404, 'Ese personaje no existe');
    const nuevo = !repo.personajeDe(db, campanaId, jugador.id);
    const fila = guardar(campanaId, jugador.id, { ...pre.personaje, estado: undefined });
    if (nuevo) salas.sistema(campanaId, `${jugador.nombre} se presenta como ${fila.personaje.nombre}.`);
    return fila;
  });

  /** 4d6 descartando el menor, seis veces, con el azar del servidor. */
  app.post('/api/tirar-caracteristicas', async () => {
    const azar = op.azar ?? azarCrypto;
    const tiradas: TiradaCaracteristica[] = Array.from({ length: 6 }, () => {
      const dados = Array.from({ length: 4 }, () => azar(6));
      const descartado = Math.min(...dados);
      return { dados, descartado, total: dados.reduce((s, d) => s + d, 0) - descartado };
    });
    return { tiradas };
  });

  /* ---------- Imágenes ---------- */

  app.addContentTypeParser(['image/png', 'image/jpeg', 'image/webp', 'application/octet-stream'], { parseAs: 'buffer', bodyLimit: MAX_BYTES_IMAGEN + 1024 * 1024 }, (_req, cuerpo, hecho) =>
    hecho(null, cuerpo),
  );

  const exigirImagen = (req: FastifyRequest) => {
    const { campanaId, jugador } = exigirJugador(req);
    const { img: imgId } = req.params as { img: string };
    const i = img.obtenerImagen(db, imgId);
    if (!i || i.campanaId !== campanaId || !img.visiblePara(i, jugador.id)) throw new ErrorHttp(404, 'Esa imagen no existe');
    const esAnfitrion = repo.obtenerCampana(db, campanaId)?.anfitrion_id === jugador.id;
    return { campanaId, jugador, imagen: i, puedeEditar: i.subidaPor === jugador.id || esAnfitrion, esAnfitrion };
  };

  app.get('/api/campanas/:id/imagenes', async (req) => {
    const { campanaId, jugador } = exigirJugador(req);
    return { imagenes: img.listarImagenes(db, campanaId).filter((i) => img.visiblePara(i, jugador.id)) };
  });

  app.post('/api/campanas/:id/imagenes', async (req) => {
    const { campanaId, jugador } = exigirJugador(req);
    const q = validar(
      z.object({ tipo: z.enum([...TIPOS_IMAGEN, 'auto']).default('auto'), secreta: z.enum(['0', '1']).default('0'), nombre: z.string().trim().max(60).optional() }),
      req.query,
    );
    if (!Buffer.isBuffer(req.body) || !req.body.length) throw new ErrorHttp(400, 'No llegó ninguna imagen');
    // Margen de 1 MB en el lector para poder responder con un mensaje claro (más allá se corta la conexión).
    if (req.body.length > MAX_BYTES_IMAGEN) throw new ErrorHttp(413, 'La imagen pesa más de 8 MB');
    let procesada: img.Procesada;
    try {
      procesada = await img.procesar(req.body);
    } catch (e) {
      throw new ErrorHttp(415, (e as Error).message);
    }
    const tipo: TipoImagen = q.tipo === 'auto' ? 'objeto' : q.tipo;
    const nueva = img.crearImagen(db, campanaId, {
      subidaPor: jugador.id,
      tipo,
      nombre: q.nombre || 'Imagen nueva',
      secreta: q.secreta === '1',
      ancho: procesada.ancho,
      alto: procesada.alto,
      estado: 'describiendo',
    });
    try {
      await img.guardarArchivos(config.DATA_DIR, campanaId, nueva.id, procesada);
    } catch (e) {
      img.borrarImagen(db, nueva.id);
      throw e;
    }
    salas.avisarImagenes(campanaId);
    // La IA la describe una sola vez, sin bloquear la respuesta.
    void img.describir(proveedor, db, campanaId, procesada.paraIA, q.tipo === 'auto' ? null : q.tipo, config.MAX_USD_MES).then((d) => {
      if (!img.obtenerImagen(db, nueva.id)) return;
      img.editarImagen(db, nueva.id, {
        estado: 'lista',
        ...(d
          ? {
              nombre: q.nombre || d.nombre,
              descripcion: d.descripcion,
              etiquetas: d.etiquetas,
              ...(q.tipo === 'auto' && d.tipo ? { tipo: d.tipo } : {}),
            }
          : {}),
      });
      salas.avisarImagenes(campanaId);
    });
    return { imagen: nueva };
  });

  app.patch('/api/campanas/:id/imagenes/:img', async (req) => {
    const { campanaId, jugador, imagen, puedeEditar } = exigirImagen(req);
    if (!puedeEditar) throw new ErrorHttp(403, 'Solo quien la subió o el anfitrión pueden editarla');
    const cambios = validar(EdicionImagen, req.body);
    const nueva = img.editarImagen(db, imagen.id, cambios);
    if (imagen.secreta && cambios.secreta === false) salas.sistema(campanaId, `🖼️ ${jugador.nombre} reveló la imagen «${nueva.nombre}».`);
    salas.avisarImagenes(campanaId);
    return { imagen: nueva };
  });

  app.delete('/api/campanas/:id/imagenes/:img', async (req) => {
    const { campanaId, imagen, puedeEditar } = exigirImagen(req);
    if (!puedeEditar) throw new ErrorHttp(403, 'Solo quien la subió o el anfitrión pueden borrarla');
    if (motor.ocupado(campanaId)) throw new ErrorHttp(409, 'Espera a que el DM termine');
    img.borrarImagen(db, imagen.id);
    await img.borrarArchivos(config.DATA_DIR, campanaId, imagen.id);
    const e = repo.leerEstado(db, campanaId);
    if (e.escena.imagenId === imagen.id || e.escena.fondoId === imagen.id) {
      if (e.escena.imagenId === imagen.id) e.escena.imagenId = undefined;
      if (e.escena.fondoId === imagen.id) e.escena.fondoId = undefined;
      repo.guardarEstado(db, campanaId, e);
      salas.avisarJuego(campanaId);
    }
    salas.avisarImagenes(campanaId);
    return { ok: true };
  });

  /**
   * Cualquier jugador pone en la escena una imagen que pueda ver (mesa entre amigos: sirve para
   * mostrar lo que generaron por fuera). Si era secreta suya, al mostrarla se revela.
   */
  app.post('/api/campanas/:id/imagenes/:img/escena', async (req) => {
    const { campanaId, imagen } = exigirImagen(req);
    if (motor.ocupado(campanaId)) throw new ErrorHttp(409, 'Espera a que el DM termine');
    const e = repo.leerEstado(db, campanaId);
    e.escena.imagenId = imagen.id;
    repo.guardarEstado(db, campanaId, e);
    if (imagen.secreta) img.editarImagen(db, imagen.id, { secreta: false });
    salas.avisarJuego(campanaId);
    salas.avisarImagenes(campanaId);
    return { ok: true };
  });

  /** Deja de mostrar la imagen: la mesa vuelve a ver el paisaje del lugar. */
  app.delete('/api/campanas/:id/escena', async (req) => {
    const { campanaId } = exigirJugador(req);
    if (motor.ocupado(campanaId)) throw new ErrorHttp(409, 'Espera a que el DM termine');
    const e = repo.leerEstado(db, campanaId);
    e.escena.imagenId = undefined;
    repo.guardarEstado(db, campanaId, e);
    salas.avisarJuego(campanaId);
    return { ok: true };
  });

  /** Fondo fijo del lugar (detrás del chat). Cualquier jugador lo pone o lo quita. */
  app.post('/api/campanas/:id/imagenes/:img/fondo', async (req) => {
    const { campanaId, jugador, imagen } = exigirImagen(req);
    if (motor.ocupado(campanaId)) throw new ErrorHttp(409, 'Espera a que el DM termine');
    const e = repo.leerEstado(db, campanaId);
    e.escena.fondoId = imagen.id;
    repo.guardarEstado(db, campanaId, e);
    if (imagen.secreta) img.editarImagen(db, imagen.id, { secreta: false });
    salas.sistema(campanaId, `🏞️ ${jugador.nombre} puso «${imagen.nombre}» de fondo.`);
    salas.avisarJuego(campanaId);
    salas.avisarImagenes(campanaId);
    return { ok: true };
  });

  app.delete('/api/campanas/:id/fondo', async (req) => {
    const { campanaId } = exigirJugador(req);
    if (motor.ocupado(campanaId)) throw new ErrorHttp(409, 'Espera a que el DM termine');
    const e = repo.leerEstado(db, campanaId);
    e.escena.fondoId = undefined;
    repo.guardarEstado(db, campanaId, e);
    salas.avisarJuego(campanaId);
    return { ok: true };
  });

  /** Sirve la imagen solo a jugadores de la campaña que pueden verla. */
  app.get('/api/imagenes/:img', async (req, reply) => {
    const { img: imgId } = req.params as { img: string };
    const i = img.obtenerImagen(db, imgId);
    const jugadorId = i ? jugadorDe(req, i.campanaId) : null;
    if (!i || !jugadorId || !img.visiblePara(i, jugadorId)) throw new ErrorHttp(404, 'Esa imagen no existe');
    const mini = (req.query as { mini?: string }).mini === '1';
    reply.header('cache-control', 'private, max-age=3600').type('image/webp');
    return reply.send(createReadStream(img.rutaImagen(config.DATA_DIR, i.campanaId, i.id, mini)));
  });

  /** Exporta la campaña completa (datos e imágenes) en un zip. Solo el anfitrión. */
  app.get('/api/campanas/:id/exportar', async (req, reply) => {
    const { campanaId, jugador } = exigirJugador(req);
    const c = repo.obtenerCampana(db, campanaId)!;
    if (c.anfitrion_id !== jugador.id) throw new ErrorHttp(403, 'Solo el anfitrión puede exportar la campaña');
    const imagenes = img.listarImagenes(db, campanaId);
    const datos = {
      formato: 'mesa-dm/1',
      exportada: new Date().toISOString(),
      campana: { nombre: c.nombre, tono: c.tono, resumen: c.resumen },
      aventura: repo.leerAventura(db, campanaId),
      estado: repo.leerEstado(db, campanaId),
      fichas: img.leerFichas(db, campanaId),
      // Sin PIN ni identificadores de sesión.
      jugadores: repo.listarJugadores(db, campanaId).map((j) => ({ id: j.id, nombre: j.nombre, color: j.color, ausente: !!j.ausente })),
      personajes: repo.listarPersonajes(db, campanaId),
      mensajes: repo.ultimosMensajes(db, campanaId, 1_000_000),
      imagenes,
    };
    const archivos: Record<string, Uint8Array | [Uint8Array, { level: 0 }]> = { 'campana.json': strToU8(JSON.stringify(datos, null, 2)) };
    for (const i of imagenes) {
      try {
        archivos[`imagenes/${i.id}.webp`] = [await leerArchivo(img.rutaImagen(config.DATA_DIR, campanaId, i.id)), { level: 0 }];
      } catch {
        // Imagen faltante en disco: se exporta el resto.
      }
    }
    const zip = zipSync(archivos, { level: 6 });
    const nombre = c.nombre.normalize('NFD').replace(/[^\w-]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'campana';
    reply.header('content-disposition', `attachment; filename="${nombre}.zip"`).type('application/zip');
    return reply.send(Buffer.from(zip));
  });

  app.post('/api/campanas/:id/salir', async (req, reply) => {
    const { id } = req.params as { id: string };
    reply.clearCookie(cookieJugador(id), { path: '/' });
    return { ok: true };
  });

  app.all('/api/*', async () => {
    throw new ErrorHttp(404, 'No existe');
  });

  // Tiempo real: se autentica con las mismas cookies.
  io.on('connection', (socket) => {
    const cookies = app.parseCookie(socket.handshake.headers.cookie ?? '');
    const campanaId = String(socket.handshake.auth?.campanaId ?? '');
    const acceso = leerFirmada(cookies.acceso) === 'ok';
    const jugadorId = leerFirmada(cookies[cookieJugador(campanaId)]);
    if (!acceso || !jugadorId) {
      socket.emit('error_sala', 'Sesión no válida');
      socket.disconnect(true);
      return;
    }
    salas.conectar(socket, campanaId, jugadorId);
  });

  await montarCliente(app, op.cliente, op.dist);
  app.addHook('onClose', async () => {
    io.close();
  });
  return { app, io, salas, motor };
}

async function montarCliente(app: ReturnType<typeof Fastify>, modo: OpcionesApp['cliente'], dist = resolve('dist/client')) {
  if (modo === 'ninguno') return;
  const raiz = resolve('src/client');

  if (modo === 'vite') {
    const { createServer } = await import('vite');
    const middie = (await import('@fastify/middie')).default;
    await app.register(middie);
    const vite = await createServer({
      configFile: resolve('vite.config.ts'),
      server: { middlewareMode: true, hmr: { server: app.server } },
      appType: 'custom',
    });
    app.use(vite.middlewares);
    app.addHook('onClose', async () => vite.close());
    app.setNotFoundHandler(async (req: FastifyRequest, reply: FastifyReply) => {
      const html = await vite.transformIndexHtml(req.url, await readFile(resolve(raiz, 'index.html'), 'utf8'));
      return reply.type('text/html').send(html);
    });
    return;
  }

  if (!existsSync(resolve(dist, 'index.html'))) {
    throw new Error(`No existe ${dist}. Corre "npm run build" antes de "npm start".`);
  }
  const estatico = (await import('@fastify/static')).default;
  // wildcard: busca cada archivo al pedirlo, así una página reconstruida funciona sin reiniciar el servidor.
  await app.register(estatico, {
    root: dist,
    wildcard: true,
    // `npm run build` deja también .br y .gz: se manda el más ligero que entienda el navegador.
    preCompressed: true,
    // Lo de /assets lleva una huella en el nombre: si cambia, cambia de nombre. Se puede guardar para siempre.
    setHeaders: (respuesta: FastifyReply, ruta: string) => {
      if (/^assets[\\/]/.test(relative(dist, ruta))) respuesta.header('cache-control', 'public, max-age=31536000, immutable');
    },
  });
  app.setNotFoundHandler(async (req: FastifyRequest, reply: FastifyReply) => {
    // Un archivo de la página que no existe es un 404 de verdad (no la página, que el navegador no sabría leer).
    if (req.url.startsWith('/assets/') || req.url.startsWith('/api/')) return reply.status(404).send({ error: 'No existe' });
    return reply.sendFile('index.html');
  });
}
