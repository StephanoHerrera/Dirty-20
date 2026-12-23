import { useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import type { EstadoSala, JugadorPublico, Mensaje, PersonajeEnMesa } from '../shared/types';
import type { PeticionTirada } from '../shared/schemas';

type Respuesta = { ok: true } | { ok: false; error: string };

/** Conexión en tiempo real a la sala. Al reconectar, el servidor reenvía el estado completo. */
export function useSala(campanaId: string, alMensaje?: (m: Mensaje) => void) {
  const [estado, setEstado] = useState<EstadoSala | null>(null);
  const [conectado, setConectado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const socketRef = useRef<Socket | null>(null);
  const alMensajeRef = useRef(alMensaje);
  alMensajeRef.current = alMensaje;

  useEffect(() => {
    const s = io({ auth: { campanaId } });
    socketRef.current = s;
    s.on('connect', () => setConectado(true));
    s.on('disconnect', () => setConectado(false));
    s.on('estado', (e: EstadoSala) => {
      setEstado(e);
      setError(null);
    });
    s.on('jugadores', (jugadores: JugadorPublico[]) => setEstado((e) => (e ? { ...e, jugadores } : e)));
    s.on('personajes', (personajes: PersonajeEnMesa[]) => setEstado((e) => (e ? { ...e, personajes } : e)));
    s.on('mensaje', (m: Mensaje) => {
      setEstado((e) => (e ? { ...e, mensajes: [...e.mensajes, m].slice(-300) } : e));
      alMensajeRef.current?.(m);
    });
    s.on('error_sala', (texto: string) => setError(texto));
    return () => {
      s.disconnect();
    };
  }, [campanaId]);

  const emitir = (evento: string, datos: unknown) =>
    new Promise<Respuesta>((resolve) => {
      const s = socketRef.current;
      if (!s?.connected) return resolve({ ok: false, error: 'Sin conexión. Reintentando…' });
      s.timeout(8000).emit(evento, datos, (err: Error | null, r: Respuesta) =>
        resolve(err ? { ok: false, error: 'El servidor no respondió' } : r),
      );
    });

  return {
    estado,
    conectado,
    error,
    chat: (texto: string) => emitir('chat', { texto }),
    tirar: (p: PeticionTirada) => emitir('tirar', p),
  };
}
