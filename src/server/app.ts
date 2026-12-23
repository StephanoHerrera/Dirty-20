import Fastify, { type FastifyReply, type FastifyRequest } from 'fastify';
import cookie from '@fastify/cookie';
import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { Server } from 'socket.io';
import { z } from 'zod';
import { Personaje, prepararPersonaje, validarPersonaje } from '../shared/personaje';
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
import { AVENTURAS, aventuraPorId } from './dm/aventuras';
import { crearProveedor, type ProveedorLLM } from './llm';

export interface OpcionesApp {
  config: Config;
  db: DB;
  /** 'vite' en desarrollo, 'estatico' en producción, 'ninguno' en pruebas. */
  cliente: 'vite' | 'estatico' | 'ninguno';
  azar?: Azar;
  logger?: boolean;
  /** Proveedor de IA (en pruebas, uno simulado). Por defecto, según .env. */
  proveedor?: ProveedorLLM;
}

const UN_ANO = 60 * 60 * 24 * 365;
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
  const salas = new Salas(io, db, azar, config.MAX_USD_MES);
  const motor = new MotorDM(db, salas, op.proveedor ?? crearProveedor(config), { maxUsdMes: config.MAX_USD_MES, azar });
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

  app.get('/api/sesion', async (req) => ({ acceso: tieneAcceso(req) }));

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

  app.post('/api/campanas', async (req, reply) => {
    const datos = validar(CrearCampanaBody, req.body);
    const aventuraId = datos.rapida ? 'molino' : datos.aventura;
    const aventura = aventuraId ? aventuraPorId.get(aventuraId) : undefined;
    if (aventuraId && !aventura) throw new ErrorHttp(400, 'Esa aventura no existe');
    const { campana, jugador } = repo.crearCampana(db, datos.nombre, datos.jugador, datos.pin, { tono: datos.tono, aventura, rapida: datos.rapida });
    if (datos.rapida) asignarPregenerado(campana.id, jugador.id);
    reply.setCookie(cookieJugador(campana.id), jugador.id, COOKIE);
    return { id: campana.id, nombre: campana.nombre, invitacion: campana.invitacion };
  });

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
      return { jugadorId: existente.id, nuevo: false };
    }

    // Jugador nuevo: solo con el enlace de invitación.
    if (!datos.invitacion || !compararSeguro(datos.invitacion, c.invitacion)) {
      throw new ErrorHttp(403, 'No hay nadie con ese nombre. Para unirte por primera vez usa el enlace de invitación.');
    }
    if (repo.listarJugadores(db, id).length >= repo.MAX_JUGADORES) {
      throw new ErrorHttp(409, `La mesa ya está llena (${repo.MAX_JUGADORES} jugadores)`);
    }
    const j = repo.crearJugador(db, id, datos.nombre, datos.pin);
    reply.setCookie(cookieJugador(id), j.id, COOKIE);
    salas.sistema(id, `${j.nombre} se unió a la mesa.`);
    if (repo.leerEstado(db, id).rapida) {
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
    const anterior = repo.personajeDe(db, campanaId, jugadorId)?.personaje;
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

  await montarCliente(app, op.cliente);
  app.addHook('onClose', async () => {
    io.close();
  });
  return { app, io, salas, motor };
}

async function montarCliente(app: ReturnType<typeof Fastify>, modo: OpcionesApp['cliente']) {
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

  const dist = resolve('dist/client');
  if (!existsSync(resolve(dist, 'index.html'))) {
    throw new Error('No existe dist/client. Corre "npm run build" antes de "npm start".');
  }
  const estatico = (await import('@fastify/static')).default;
  await app.register(estatico, { root: dist, wildcard: false });
  app.setNotFoundHandler(async (_req: FastifyRequest, reply: FastifyReply) => reply.sendFile('index.html'));
}
