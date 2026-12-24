import { randomInt } from 'node:crypto';
import type { Server, Socket } from 'socket.io';
import { z } from 'zod';
import type { DB } from '../db';
import { MensajeChat, PeticionTirada } from '../../shared/schemas';
import { tirar, type Azar } from '../../shared/dice';
import { CONDICIONES } from '../../shared/juego';
import { ObjetoInventario, calcular } from '../../shared/personaje';
import type { EstadoSala, JugadorPublico, ResultadoTirada, TipoMensaje } from '../../shared/types';
import type { MotorDM } from '../dm/motor';
import * as repo from './repo';
import * as img from '../imagenes';
import { Ficha } from '../../shared/imagenes';

export const azarCrypto: Azar = (caras) => randomInt(1, caras + 1);

type Ack = (r: { ok: true } | { ok: false; error: string }) => void;

const Accion = z.object({ texto: z.string().trim().min(1, 'Escribe qué haces').max(1000), ooc: z.boolean().default(false) });

const AccionAnfitrion = z.discriminatedUnion('accion', [
  z.object({ accion: z.literal('iniciar') }),
  z.object({ accion: z.literal('pausar'), valor: z.boolean() }),
  z.object({ accion: z.literal('deshacer') }),
  z.object({ accion: z.literal('rehacer') }),
  z.object({ accion: z.literal('ausente'), jugadorId: z.string().max(30), valor: z.boolean() }),
  z.object({
    accion: z.literal('corregir'),
    personajeId: z.string().max(30),
    pv: z.number().int().min(0).max(999).optional(),
    pvTemp: z.number().int().min(0).max(999).optional(),
    oro: z.number().int().min(0).max(1_000_000).optional(),
    condiciones: z.array(z.enum(CONDICIONES)).max(15).optional(),
    equipo: z.array(ObjetoInventario).max(60).optional(),
  }),
]);

/** Sala en tiempo real: presencia, chat, dados y estado de la partida. */
export class Salas {
  /** campaña → jugador → nº de pestañas conectadas */
  private conectados = new Map<string, Map<string, number>>();
  motor!: MotorDM;

  constructor(
    private io: Server,
    private db: DB,
    private azar: Azar = azarCrypto,
    private maxUsdMes = 3,
    /** Dirección pública fija (URL_PUBLICA), para que el enlace de invitación sirva fuera de casa. */
    private urlPublica?: string,
  ) {}

  jugadoresPublicos(campanaId: string): JugadorPublico[] {
    const campana = repo.obtenerCampana(this.db, campanaId);
    const online = this.conectados.get(campanaId);
    return repo.listarJugadores(this.db, campanaId).map((j) => ({
      id: j.id,
      nombre: j.nombre,
      color: j.color,
      anfitrion: campana?.anfitrion_id === j.id,
      ausente: !!j.ausente,
      conectado: (online?.get(j.id) ?? 0) > 0,
    }));
  }

  /**
   * Mesas con alguien conectado ahora mismo. Se muestran en el inicio para que quien abra el enlace
   * fijo llegue a la mesa de sus amigos en vez de crear otra. Las partidas viejas no aparecen.
   */
  mesasAbiertas(): { nombre: string; invitacion: string; conectados: string[] }[] {
    const mesas = [];
    for (const [id, online] of this.conectados) {
      const campana = repo.obtenerCampana(this.db, id);
      const conectados = repo
        .listarJugadores(this.db, id)
        .filter((j) => (online.get(j.id) ?? 0) > 0)
        .map((j) => j.nombre);
      if (campana && conectados.length) mesas.push({ nombre: campana.nombre, invitacion: campana.invitacion, conectados });
    }
    return mesas;
  }

  /** Saca a todos de todas las mesas (antes de borrar las partidas). */
  cerrarTodas(aviso: string) {
    this.io.emit('error_sala', aviso);
    this.io.disconnectSockets(true);
    this.conectados.clear();
  }

  estadoPara(campanaId: string, jugadorId: string): EstadoSala {
    const campana = repo.obtenerCampana(this.db, campanaId)!;
    return {
      campana: {
        id: campana.id,
        nombre: campana.nombre,
        tono: campana.tono,
        resumen: campana.resumen,
        anfitrionId: campana.anfitrion_id ?? '',
        ...(campana.anfitrion_id === jugadorId ? { invitacion: campana.invitacion, ...(this.urlPublica ? { urlPublica: this.urlPublica } : {}) } : {}),
      },
      yo: jugadorId,
      jugadores: this.jugadoresPublicos(campanaId),
      personajes: repo.listarPersonajes(this.db, campanaId),
      mensajes: repo.ultimosMensajes(this.db, campanaId),
      imagenes: this.imagenesPara(campanaId, jugadorId),
      fichas: img.leerFichas(this.db, campanaId),
      ...this.juegoPublico(campanaId),
    };
  }

  private imagenesPara(campanaId: string, jugadorId: string) {
    return img.listarImagenes(this.db, campanaId).filter((i) => img.visiblePara(i, jugadorId));
  }

  /** Cada quien recibe solo las imágenes que puede ver (las secretas, solo quien las subió). */
  async avisarImagenes(campanaId: string) {
    for (const s of await this.io.in(campanaId).fetchSockets()) s.emit('imagenes', this.imagenesPara(campanaId, s.data.jugadorId));
  }

  private juegoPublico(campanaId: string) {
    const campana = repo.obtenerCampana(this.db, campanaId)!;
    return {
      juego: repo.leerEstado(this.db, campanaId),
      pausada: !!campana.pausada,
      gasto: { campana: repo.gastoCampana(this.db, campanaId), mes: repo.gastoMes(this.db), tope: this.maxUsdMes },
    };
  }

  avisarPersonajes(campanaId: string) {
    this.io.to(campanaId).emit('personajes', repo.listarPersonajes(this.db, campanaId));
  }

  avisarJugadores(campanaId: string) {
    this.io.to(campanaId).emit('jugadores', this.jugadoresPublicos(campanaId));
  }

  avisarJuego(campanaId: string) {
    this.io.to(campanaId).emit('juego', this.juegoPublico(campanaId));
  }

  /** Texto de la narración que se va generando (null = terminó). */
  parcial(campanaId: string, texto: string | null) {
    this.io.to(campanaId).emit('narracion_parcial', texto);
  }

  /** Reenvía el estado completo a cada conectado (tras deshacer o restaurar). */
  async reenviarEstado(campanaId: string) {
    for (const s of await this.io.in(campanaId).fetchSockets()) s.emit('estado', this.estadoPara(campanaId, s.data.jugadorId));
  }

  publicar(
    campanaId: string,
    m: { tipo: TipoMensaje; autor: string; autorId: string | null; texto: string; tirada?: ResultadoTirada; extra?: Record<string, unknown> },
  ) {
    const msg = repo.agregarMensaje(this.db, campanaId, m);
    this.io.to(campanaId).emit('mensaje', msg);
    return msg;
  }

  sistema(campanaId: string, texto: string) {
    this.publicar(campanaId, { tipo: 'sistema', autorId: null, autor: 'Mesa', texto });
  }

  conectar(socket: Socket, campanaId: string, jugadorId: string) {
    const campana = repo.obtenerCampana(this.db, campanaId);
    const jugador = repo.obtenerJugador(this.db, jugadorId);
    if (!campana || !jugador || jugador.campana_id !== campanaId) {
      socket.emit('error_sala', 'No perteneces a esta campaña');
      socket.disconnect(true);
      return;
    }

    socket.data.jugadorId = jugadorId;
    socket.join(campanaId);
    const online = this.conectados.get(campanaId) ?? new Map<string, number>();
    this.conectados.set(campanaId, online);
    online.set(jugadorId, (online.get(jugadorId) ?? 0) + 1);
    socket.emit('estado', this.estadoPara(campanaId, jugadorId));
    this.avisarJugadores(campanaId);

    /** Ejecuta un manejador y responde ok/error al cliente. */
    const manejar = <T>(esquema: z.ZodType<T>, f: (d: T) => void) => (datos: unknown, ack?: Ack) => {
      const r = esquema.safeParse(datos ?? {});
      if (!r.success) return ack?.({ ok: false, error: r.error.issues[0].message });
      try {
        f(r.data);
        ack?.({ ok: true });
      } catch (e) {
        ack?.({ ok: false, error: (e as Error).message });
      }
    };

    // Charla fuera del juego (la IA no la ve).
    socket.on(
      'chat',
      manejar(MensajeChat, (d) => this.publicar(campanaId, { tipo: 'jugador', autorId: jugador.id, autor: jugador.nombre, texto: d.texto, extra: { ooc: true } })),
    );

    socket.on(
      'accion',
      manejar(Accion, (d) => {
        if (d.ooc) return this.publicar(campanaId, { tipo: 'jugador', autorId: jugador.id, autor: jugador.nombre, texto: d.texto, extra: { ooc: true } });
        if (!repo.personajeDe(this.db, campanaId, jugadorId)) throw new Error('Primero crea o elige tu personaje');
        this.motor.accion(campanaId, jugadorId, d.texto);
      }),
    );

    socket.on(
      'mover_ficha',
      manejar(z.object({ mapa: z.string().max(20), id: z.string().max(30), x: Ficha.shape.x, y: Ficha.shape.y }), (d) => {
        const mapa = img.obtenerImagen(this.db, d.mapa);
        if (!mapa || mapa.campanaId !== campanaId) throw new Error('Ese mapa no existe');
        const fichas = img.leerFichas(this.db, campanaId);
        fichas[d.mapa] = { ...fichas[d.mapa], [d.id]: { x: d.x, y: d.y } };
        img.guardarFichas(this.db, campanaId, fichas);
        socket.broadcast.to(campanaId).emit('ficha', d);
      }),
    );

    socket.on('forzar', manejar(z.object({}), () => this.motor.forzar(campanaId)));
    socket.on('reintentar', manejar(z.object({}), () => this.motor.reintentar(campanaId)));
    socket.on('tirar_pendiente', manejar(z.object({ id: z.string().max(40) }), (d) => this.motor.tirarPendiente(campanaId, jugadorId, d.id)));

    // Tiro libre (no lo pidió el DM).
    socket.on(
      'tirar',
      manejar(PeticionTirada, (d) => {
        const t = tirar(d, this.azar);
        repo.guardarTirada(this.db, campanaId, jugador.id, t);
        this.publicar(campanaId, { tipo: 'tirada', autorId: jugador.id, autor: jugador.nombre, texto: `${t.etiqueta ? t.etiqueta + ': ' : ''}${t.formula} → ${t.texto}`, tirada: t });
      }),
    );

    socket.on(
      'anfitrion',
      manejar(AccionAnfitrion, (d) => {
        if (repo.obtenerCampana(this.db, campanaId)?.anfitrion_id !== jugadorId) throw new Error('Solo el anfitrión puede hacer eso');
        if (d.accion === 'iniciar') this.motor.iniciar(campanaId);
        if (d.accion === 'pausar') this.motor.pausar(campanaId, d.valor);
        if (d.accion === 'deshacer') this.motor.deshacer(campanaId);
        if (d.accion === 'rehacer') this.motor.rehacer(campanaId);
        if (d.accion === 'ausente') {
          const j = repo.obtenerJugador(this.db, d.jugadorId);
          if (!j || j.campana_id !== campanaId) throw new Error('Ese jugador no está en la campaña');
          repo.marcarAusente(this.db, j.id, d.valor);
          this.avisarJugadores(campanaId);
          this.sistema(campanaId, d.valor ? `${j.nombre} queda ausente: su personaje pasa a segundo plano.` : `${j.nombre} vuelve a la mesa.`);
        }
        if (d.accion === 'corregir') {
          if (this.motor.ocupado(campanaId)) throw new Error('Espera a que el DM termine');
          const fila = repo.listarPersonajes(this.db, campanaId).find((p) => p.id === d.personajeId);
          if (!fila) throw new Error('Ese personaje no existe');
          const p = fila.personaje;
          const max = calcular(p).pvMax;
          p.estado ??= { pv: max, pvTemp: 0, condiciones: [], espaciosUsados: [], dadosGolpeUsados: 0, salvacionesMuerte: { exitos: 0, fallos: 0 }, recursos: {} };
          if (d.pv !== undefined) p.estado.pv = Math.min(max, d.pv);
          if (d.pvTemp !== undefined) p.estado.pvTemp = d.pvTemp;
          if (d.condiciones) p.estado.condiciones = d.condiciones;
          if (d.oro !== undefined) p.oro = d.oro;
          if (d.equipo) p.equipo = d.equipo;
          repo.guardarPersonaje(this.db, campanaId, fila.jugadorId, p);
          this.avisarPersonajes(campanaId);
          this.sistema(campanaId, `🛠️ El anfitrión corrigió la hoja de ${p.nombre}.`);
        }
      }),
    );

    socket.on('disconnect', () => {
      const n = (online.get(jugadorId) ?? 1) - 1;
      if (n > 0) online.set(jugadorId, n);
      else online.delete(jugadorId);
      this.avisarJugadores(campanaId);
    });
  }
}
