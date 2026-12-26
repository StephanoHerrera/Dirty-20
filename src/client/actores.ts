import { useEffect, useRef, useState } from 'react';
import { calcular, type Personaje } from '../shared/personaje';
import { monstruoPorId } from '../shared/monstruos';
import type { EstadoSala, JugadorPublico } from '../shared/types';

/** Calcular una hoja cuesta: se guarda mientras el personaje no cambie. */
const hojas = new WeakMap<Personaje, ReturnType<typeof calcular>>();
export function hojaDe(p: Personaje) {
  let h = hojas.get(p);
  if (!h) hojas.set(p, (h = calcular(p)));
  return h;
}

/** Cualquiera que aparece en escena, héroe o enemigo, con lo que hace falta para dibujarlo. */
export interface Actor {
  id: string;
  tipo: 'pj' | 'monstruo';
  nombre: string;
  /** Para espacios chicos: «Tobías «Tobi» Ramaseca» → «Tobi». */
  corto: string;
  color: string;
  imagen?: string;
  clase?: string;
  nivel?: number;
  criatura?: string;
  pv: number;
  pvMax: number;
  temp: number;
  ca: number;
  condiciones: string[];
  inspirado: boolean;
  concentracion?: string;
  muerte?: { exitos: number; fallos: number };
  jugador?: JugadorPublico;
  soyYo: boolean;
  enTurno: boolean;
  /** Ya mandó su acción de este turno. */
  actuo: boolean;
  /** El DM lo está esperando (falta su acción o su tirada). */
  espera: boolean;
  iniciativa?: number;
}

export const COLOR_ENEMIGO = '#c2334a';

export function nombreCorto(nombre: string): string {
  const apodo = nombre.match(/[«"“](.+?)[»"”]/)?.[1];
  if (apodo) return apodo;
  const [a, b] = nombre.replace(/,.*$/, '').split(/\s+/);
  return b && /^\d+$/.test(b) ? `${a} ${b}` : a;
}

export function actoresDe(estado: EstadoSala): { grupo: Actor[]; enemigos: Actor[]; orden: Actor[] | null } {
  const j = estado.juego;
  const c = j.combate;
  const turno = c?.orden[c.turno]?.id;
  const iniciativa = new Map(c?.orden.map((x) => [x.id, x.iniciativa]));
  const jugador = (id: string) => estado.jugadores.find((x) => x.id === id);
  const enMesa = estado.personajes.filter((p) => !jugador(p.jugadorId)?.ausente);
  const conectados = enMesa.filter((p) => jugador(p.jugadorId)?.conectado);
  const seEspera = j.iniciada && j.dm === 'libre' && !estado.pausada && j.acciones.length > 0 && !c && !j.tiradasPendientes.length;
  // Igual que el servidor: no se espera a quien está ausente, se desconectó o tiene a su héroe inconsciente.
  const presentes = conectados.length ? conectados : enMesa;
  const enPie = presentes.filter((p) => (p.personaje.estado?.pv ?? 1) > 0);
  const esperados = new Set((enPie.length ? enPie : presentes).map((p) => p.id));

  const grupo = estado.personajes.map((f): Actor => {
    const p = f.personaje;
    const h = hojaDe(p);
    const jug = jugador(f.jugadorId);
    const actuo = j.acciones.some((a) => a.jugadorId === f.jugadorId && !a.giro);
    return {
      id: f.id,
      tipo: 'pj',
      nombre: p.nombre,
      corto: nombreCorto(p.nombre),
      color: jug?.color ?? '#f59e0b',
      imagen: p.identidad.imagen,
      clase: p.clase,
      nivel: p.nivel,
      pv: p.estado?.pv ?? h.pvMax,
      pvMax: h.pvMax,
      temp: p.estado?.pvTemp ?? 0,
      ca: h.ca,
      condiciones: p.estado?.condiciones ?? [],
      inspirado: !!p.estado?.inspirado,
      concentracion: p.estado?.concentracion,
      muerte: p.estado?.salvacionesMuerte,
      jugador: jug,
      soyYo: f.jugadorId === estado.yo,
      enTurno: turno === f.id,
      actuo,
      espera: j.tiradasPendientes.some((t) => t.personajeId === f.id) || (seEspera && !actuo && esperados.has(f.id)),
      iniciativa: iniciativa.get(f.id),
    };
  });
  // Tu héroe siempre va primero: así lo encuentras sin buscar.
  grupo.sort((a, b) => Number(b.soyYo) - Number(a.soyYo));
  const enemigos = j.monstruos.map(
    (m): Actor => ({
      id: m.id,
      tipo: 'monstruo',
      nombre: m.nombre,
      corto: nombreCorto(m.nombre),
      color: COLOR_ENEMIGO,
      criatura: monstruoPorId.get(m.monstruoId)?.tipo,
      pv: m.pv,
      pvMax: m.pvMax,
      temp: 0,
      ca: m.ca,
      condiciones: m.condiciones,
      inspirado: false,
      soyYo: false,
      enTurno: turno === m.id,
      actuo: false,
      espera: false,
      iniciativa: iniciativa.get(m.id),
    }),
  );
  const todos = new Map([...grupo, ...enemigos].map((a) => [a.id, a]));
  return { grupo, enemigos, orden: c ? c.orden.flatMap((x) => todos.get(x.id) ?? []) : null };
}

/** Cuánto cambió un número desde la última vez (para los «−7» y «+5» que flotan). */
export function useCambio(valor: number): { delta: number; clave: number } | null {
  const antes = useRef(valor);
  const clave = useRef(0);
  const [cambio, setCambio] = useState<{ delta: number; clave: number } | null>(null);
  useEffect(() => {
    const delta = valor - antes.current;
    antes.current = valor;
    if (!delta) return;
    setCambio({ delta, clave: ++clave.current });
    const t = setTimeout(() => setCambio(null), 1600);
    return () => clearTimeout(t);
  }, [valor]);
  return cambio;
}
