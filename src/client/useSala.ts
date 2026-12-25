import { useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import type { EstadoSala, JugadorPublico, JuegoPublico, Mensaje, PersonajeEnMesa, Votacion } from '../shared/types';
import type { PeticionTirada } from '../shared/schemas';
import type { Imagen } from '../shared/imagenes';

export type Respuesta = { ok: true } | { ok: false; error: string };

/** Conexión en tiempo real a la sala. Al reconectar, el servidor reenvía el estado completo. */
export function useSala(campanaId: string, alMensaje?: (m: Mensaje) => void) {
  const [estado, setEstado] = useState<EstadoSala | null>(null);
  const [parcial, setParcial] = useState<string | null>(null);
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
    s.on('juego', (j: JuegoPublico) => setEstado((e) => (e ? { ...e, ...j } : e)));
    s.on('votacion', (votacion: Votacion | null) => setEstado((e) => (e ? { ...e, votacion } : e)));
    s.on('imagenes', (imagenes: Imagen[]) => setEstado((e) => (e ? { ...e, imagenes } : e)));
    s.on('ficha', (f: { mapa: string; id: string; x: number; y: number }) =>
      setEstado((e) => (e ? { ...e, fichas: { ...e.fichas, [f.mapa]: { ...e.fichas[f.mapa], [f.id]: { x: f.x, y: f.y } } } } : e)),
    );
    s.on('narracion_parcial', (t: string | null) => setParcial(t));
    s.on('mensaje', (m: Mensaje) => {
      setEstado((e) => (e ? { ...e, mensajes: [...e.mensajes, m].slice(-300) } : e));
      alMensajeRef.current?.(m);
    });
    s.on('error_sala', (texto: string) => setError(texto));
    return () => {
      s.disconnect();
    };
  }, [campanaId]);

  const emitir = (evento: string, datos: unknown = {}) =>
    new Promise<Respuesta>((resolve) => {
      const s = socketRef.current;
      if (!s?.connected) return resolve({ ok: false, error: 'Sin conexión. Reintentando…' });
      s.timeout(10000).emit(evento, datos, (err: Error | null, r: Respuesta) => resolve(err ? { ok: false, error: 'El servidor no respondió' } : r));
    });

  return {
    estado,
    parcial,
    conectado,
    error,
    emitir,
    accion: (texto: string, ooc = false) => emitir('accion', { texto, ooc }),
    tirar: (p: PeticionTirada) => emitir('tirar', p),
    tirarPendiente: (id: string, inspiracion = false) => emitir('tirar_pendiente', { id, inspiracion }),
    ayudar: (id: string) => emitir('ayudar', { id }),
    giro: (texto: string) => emitir('giro', { texto }),
    preparado: (objeto: string) => emitir('preparado', { objeto }),
    tomarBotin: (indice: number, todo = false) => emitir('tomar_botin', { indice, todo }),
    saltar: (tema?: string) => emitir('saltar', tema ? { tema } : {}),
    forzar: () => emitir('forzar'),
    abrirVotacion: (pregunta: string, opciones: string[]) => emitir('votacion_abrir', { pregunta, opciones }),
    votar: (opcion: number) => emitir('votar', { opcion }),
    marcarListo: (valor: boolean) => emitir('listo', { valor }),
    ajustarSesion: (datos: Record<string, unknown>) => emitir('sesion_cero', datos),
    cerrarVotacion: (cancelar = false) => emitir('votacion_cerrar', { cancelar }),
    reintentar: () => emitir('reintentar'),
    anfitrion: (datos: Record<string, unknown>) => emitir('anfitrion', datos),
    moverFicha: (mapa: string, id: string, x: number, y: number) => {
      setEstado((e) => (e ? { ...e, fichas: { ...e.fichas, [mapa]: { ...e.fichas[mapa], [id]: { x, y } } } } : e));
      return emitir('mover_ficha', { mapa, id, x, y });
    },
  };
}
