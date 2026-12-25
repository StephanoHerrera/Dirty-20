import { randomInt } from 'node:crypto';
import type { Server, Socket } from 'socket.io';
import { z } from 'zod';
import type { DB } from '../db';
import { MensajeChat, PeticionTirada } from '../../shared/schemas';
import { tirar, type Azar } from '../../shared/dice';
import { CONDICIONES, DIFICULTADES, ENFOQUES } from '../../shared/juego';
import { ObjetoInventario, calcular } from '../../shared/personaje';
import type { EstadoSala, JugadorPublico, ResultadoTirada, TipoMensaje, Votacion } from '../../shared/types';
import { idCorto } from '../auth';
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
  z.object({ accion: z.literal('terminar_sesion') }),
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

const AbrirVotacion = z.object({
  pregunta: z.string().trim().max(120).default(''),
  opciones: z.array(z.string().trim().min(1).max(200)).min(2, 'Pon al menos dos opciones').max(5, 'Máximo cinco opciones'),
});

/** Sala en tiempo real: presencia, chat, dados y estado de la partida. */
export class Salas {
  /** campaña → jugador → nº de pestañas conectadas */
  private conectados = new Map<string, Map<string, number>>();
  /** Votación abierta por campaña. Vive en memoria: si el servidor se reinicia, se vuelve a abrir. */
  private votaciones = new Map<string, Votacion>();
  /** Quién marcó «Estoy listo» en la sala de espera. En memoria: no hace falta guardarlo. */
  private listos = new Map<string, Set<string>>();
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
      listo: !!this.listos.get(campanaId)?.has(j.id),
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
    this.votaciones.clear();
    this.listos.clear();
  }

  estaConectado(campanaId: string, jugadorId: string) {
    return (this.conectados.get(campanaId)?.get(jugadorId) ?? 0) > 0;
  }

  /* ---------- Votaciones ---------- */

  private avisarVotacion(campanaId: string) {
    this.io.to(campanaId).emit('votacion', this.votaciones.get(campanaId) ?? null);
  }

  /** Votan los que juegan ahora: con personaje, no ausentes y conectados. */
  private votantes(campanaId: string) {
    const conPersonaje = new Set(repo.listarPersonajes(this.db, campanaId).map((p) => p.jugadorId));
    return repo.listarJugadores(this.db, campanaId).filter((j) => conPersonaje.has(j.id) && !j.ausente && this.estaConectado(campanaId, j.id));
  }

  abrirVotacion(campanaId: string, jugadorId: string, datos: z.infer<typeof AbrirVotacion>) {
    if (this.votaciones.has(campanaId)) throw new Error('Ya hay una votación abierta');
    if (!repo.leerEstado(this.db, campanaId).iniciada) throw new Error('Primero hay que empezar la aventura');
    const autor = repo.obtenerJugador(this.db, jugadorId)!;
    const opciones = [...new Set(datos.opciones)];
    if (opciones.length < 2) throw new Error('Pon al menos dos opciones distintas');
    const v: Votacion = { id: idCorto(), pregunta: datos.pregunta || '¿Qué hacemos?', opciones, votos: {}, autorId: jugadorId, autor: autor.nombre };
    this.votaciones.set(campanaId, v);
    this.sistema(campanaId, `🗳️ ${autor.nombre} abrió una votación: ${v.pregunta}`);
    this.avisarVotacion(campanaId);
  }

  votar(campanaId: string, jugadorId: string, opcion: number) {
    const v = this.votaciones.get(campanaId);
    if (!v) throw new Error('No hay votación abierta');
    if (!repo.personajeDe(this.db, campanaId, jugadorId)) throw new Error('Necesitas un personaje para votar');
    if (opcion >= v.opciones.length) throw new Error('Esa opción no existe');
    v.votos[jugadorId] = opcion;
    this.avisarVotacion(campanaId);
    this.revisarVotacion(campanaId);
  }

  /** Si ya votaron todos los que están jugando, se cierra sola. */
  revisarVotacion(campanaId: string) {
    const v = this.votaciones.get(campanaId);
    if (v && Object.keys(v.votos).length && this.votantes(campanaId).every((j) => j.id in v.votos)) this.cerrarVotacion(campanaId);
  }

  cerrarVotacion(campanaId: string, cancelar = false) {
    const v = this.votaciones.get(campanaId);
    if (!v) throw new Error('No hay votación abierta');
    this.votaciones.delete(campanaId);
    this.avisarVotacion(campanaId);
    const cuenta = v.opciones.map((_, i) => Object.values(v.votos).filter((x) => x === i).length);
    const total = Object.keys(v.votos).length;
    if (cancelar || !total) return this.sistema(campanaId, '🗳️ Se canceló la votación.');
    const max = Math.max(...cuenta);
    const empatadas = cuenta.flatMap((n, i) => (n === max ? [i] : []));
    const ganadora = empatadas[this.azar(empatadas.length) - 1];
    const texto = v.opciones[ganadora];
    this.sistema(campanaId, `🗳️ El grupo decidió: «${texto}» (${max} de ${total} ${total === 1 ? 'voto' : 'votos'})${empatadas.length > 1 ? ' · hubo empate y lo decidieron los dados 🎲' : ''}.`);
    this.motor.decisionGrupo(campanaId, texto);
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
      votacion: this.votaciones.get(campanaId) ?? null,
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
    socket.on(
      'listo',
      manejar(z.object({ valor: z.boolean() }), (d) => {
        const set = this.listos.get(campanaId) ?? new Set<string>();
        if (d.valor) set.add(jugadorId);
        else set.delete(jugadorId);
        this.listos.set(campanaId, set);
        this.avisarJugadores(campanaId);
      }),
    );
    socket.on('votacion_abrir', manejar(AbrirVotacion, (d) => this.abrirVotacion(campanaId, jugadorId, d)));
    socket.on('votar', manejar(z.object({ opcion: z.number().int().min(0).max(4) }), (d) => this.votar(campanaId, jugadorId, d.opcion)));
    socket.on(
      'votacion_cerrar',
      manejar(z.object({ cancelar: z.boolean().default(false) }), (d) => {
        const v = this.votaciones.get(campanaId);
        if (v && v.autorId !== jugadorId && repo.obtenerCampana(this.db, campanaId)?.anfitrion_id !== jugadorId) throw new Error('Solo quien abrió la votación o el anfitrión pueden cerrarla');
        this.cerrarVotacion(campanaId, d.cancelar);
      }),
    );
    socket.on('reintentar', manejar(z.object({}), () => this.motor.reintentar(campanaId)));
    socket.on(
      'tirar_pendiente',
      manejar(z.object({ id: z.string().max(40), inspiracion: z.boolean().default(false) }), (d) => this.motor.tirarPendiente(campanaId, jugadorId, d.id, d.inspiracion)),
    );

    // Sesión cero: dificultad y enfoque los decide el anfitrión; temas a evitar los agrega cualquiera, sin nombre.
    socket.on(
      'sesion_cero',
      manejar(
        z.object({
          dificultad: z.enum(DIFICULTADES).optional(),
          enfoque: z.array(z.enum(ENFOQUES)).max(4).optional(),
          agregarEvitar: z.string().trim().min(1, 'Escribe el tema').max(60).optional(),
          quitarEvitar: z.number().int().min(0).max(19).optional(),
        }),
        (d) => {
          const esAnfitrion = repo.obtenerCampana(this.db, campanaId)?.anfitrion_id === jugadorId;
          if ((d.dificultad || d.enfoque || d.quitarEvitar !== undefined) && !esAnfitrion) throw new Error('Eso lo decide el anfitrión');
          if (d.agregarEvitar && repo.leerEstado(this.db, campanaId).sesionCero.evitar.length >= 20) throw new Error('Ya hay 20 temas: quita alguno');
          this.motor.ajustarSesionCero(campanaId, (s) => {
            if (d.dificultad) s.dificultad = d.dificultad;
            if (d.enfoque) s.enfoque = [...new Set(d.enfoque)];
            if (d.agregarEvitar && !s.evitar.some((x) => x.toLowerCase() === d.agregarEvitar!.toLowerCase())) s.evitar.push(d.agregarEvitar);
            if (d.quitarEvitar !== undefined) s.evitar.splice(d.quitarEvitar, 1);
          });
          if (d.dificultad) this.sistema(campanaId, `🧭 Dificultad de la mesa: ${d.dificultad}.`);
          if (d.agregarEvitar) this.sistema(campanaId, '🛡️ Alguien agregó un tema a evitar. El DM lo respetará.');
        },
      ),
    );

    // Mecánicas para jugar en equipo y con libertad.
    socket.on('ayudar', manejar(z.object({ id: z.string().max(40) }), (d) => this.motor.ayudar(campanaId, jugadorId, d.id)));
    socket.on('giro', manejar(z.object({ texto: z.string().trim().min(3, 'Escribe el detalle que agregas').max(200) }), (d) => this.motor.giro(campanaId, jugadorId, d.texto)));
    socket.on('preparado', manejar(z.object({ objeto: z.string().max(60) }), (d) => this.motor.preparado(campanaId, jugadorId, d.objeto)));
    socket.on(
      'tomar_botin',
      manejar(z.object({ indice: z.number().int().min(0).max(19), todo: z.boolean().default(false) }), (d) => this.motor.tomarBotin(campanaId, jugadorId, d.indice, d.todo)),
    );
    // Anónimo: no se guarda ni se dice quién lo pidió.
    socket.on('saltar', manejar(z.object({ tema: z.string().trim().max(60).optional() }), (d) => this.motor.saltar(campanaId, d.tema || undefined)));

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
        if (d.accion === 'terminar_sesion') {
          if (this.motor.ocupado(campanaId)) throw new Error('Espera a que el DM termine');
          if (!repo.leerEstado(this.db, campanaId).iniciada) throw new Error('La aventura aún no empieza');
          this.sistema(campanaId, '🏁 El anfitrión terminó la sesión. Armando el resumen…');
          void this.motor.terminarSesion(campanaId).catch((e) => this.sistema(campanaId, `No se pudo armar el resumen: ${(e as Error).message}`));
        }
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
          p.estado ??= { pv: max, pvTemp: 0, condiciones: [], espaciosUsados: [], dadosGolpeUsados: 0, salvacionesMuerte: { exitos: 0, fallos: 0 }, recursos: {}, inspirado: false };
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
      if (n <= 0 && repo.obtenerCampana(this.db, campanaId)) {
        // Ya no se le espera: ni en la votación ni para que el DM responda.
        try {
          this.revisarVotacion(campanaId);
          this.motor?.revisar(campanaId);
        } catch {
          /* la partida se está borrando o cambió: no hay nada que revisar */
        }
      }
    });
  }
}
