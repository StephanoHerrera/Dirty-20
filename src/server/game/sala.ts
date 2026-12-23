import { randomInt } from 'node:crypto';
import type { Server, Socket } from 'socket.io';
import type { DB } from '../db';
import { MensajeChat, PeticionTirada } from '../../shared/schemas';
import { tirar, type Azar } from '../../shared/dice';
import type { EstadoSala, JugadorPublico } from '../../shared/types';
import * as repo from './repo';

export const azarCrypto: Azar = (caras) => randomInt(1, caras + 1);

type Ack = (r: { ok: true } | { ok: false; error: string }) => void;

/** Sala en tiempo real: presencia, chat y dados compartidos. */
export class Salas {
  /** campaña → jugador → nº de pestañas conectadas */
  private conectados = new Map<string, Map<string, number>>();

  constructor(
    private io: Server,
    private db: DB,
    private azar: Azar = azarCrypto,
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

  avisarPersonajes(campanaId: string) {
    this.io.to(campanaId).emit('personajes', repo.listarPersonajes(this.db, campanaId));
  }

  avisarJugadores(campanaId: string) {
    this.io.to(campanaId).emit('jugadores', this.jugadoresPublicos(campanaId));
  }

  sistema(campanaId: string, texto: string) {
    const m = repo.agregarMensaje(this.db, campanaId, { tipo: 'sistema', autorId: null, autor: 'Mesa', texto });
    this.io.to(campanaId).emit('mensaje', m);
  }

  conectar(socket: Socket, campanaId: string, jugadorId: string) {
    const campana = repo.obtenerCampana(this.db, campanaId);
    const jugador = repo.obtenerJugador(this.db, jugadorId);
    if (!campana || !jugador || jugador.campana_id !== campanaId) {
      socket.emit('error_sala', 'No perteneces a esta campaña');
      socket.disconnect(true);
      return;
    }

    socket.join(campanaId);
    const online = this.conectados.get(campanaId) ?? new Map<string, number>();
    this.conectados.set(campanaId, online);
    online.set(jugadorId, (online.get(jugadorId) ?? 0) + 1);

    const estado: EstadoSala = {
      campana: {
        id: campana.id,
        nombre: campana.nombre,
        ...(campana.anfitrion_id === jugadorId ? { invitacion: campana.invitacion } : {}),
      },
      yo: jugadorId,
      jugadores: this.jugadoresPublicos(campanaId),
      personajes: repo.listarPersonajes(this.db, campanaId),
      mensajes: repo.ultimosMensajes(this.db, campanaId),
    };
    socket.emit('estado', estado);
    this.avisarJugadores(campanaId);

    socket.on('chat', (datos: unknown, ack?: Ack) => {
      const r = MensajeChat.safeParse(datos);
      if (!r.success) return ack?.({ ok: false, error: r.error.issues[0].message });
      const m = repo.agregarMensaje(this.db, campanaId, {
        tipo: 'jugador',
        autorId: jugador.id,
        autor: jugador.nombre,
        texto: r.data.texto,
      });
      this.io.to(campanaId).emit('mensaje', m);
      ack?.({ ok: true });
    });

    socket.on('tirar', (datos: unknown, ack?: Ack) => {
      const r = PeticionTirada.safeParse(datos);
      if (!r.success) return ack?.({ ok: false, error: r.error.issues[0].message });
      const t = tirar(r.data, this.azar);
      repo.guardarTirada(this.db, campanaId, jugador.id, t);
      const m = repo.agregarMensaje(this.db, campanaId, {
        tipo: 'tirada',
        autorId: jugador.id,
        autor: jugador.nombre,
        texto: `${t.etiqueta ? t.etiqueta + ': ' : ''}${t.formula} → ${t.texto}`,
        tirada: t,
      });
      this.io.to(campanaId).emit('mensaje', m);
      ack?.({ ok: true });
    });

    socket.on('disconnect', () => {
      const n = (online.get(jugadorId) ?? 1) - 1;
      if (n > 0) online.set(jugadorId, n);
      else online.delete(jugadorId);
      this.avisarJugadores(campanaId);
    });
  }
}
