import { Personaje } from '../shared/personaje';
import { local } from './api';

/**
 * «Mis personajes»: los héroes que creaste fuera de una partida. Se guardan en este navegador
 * (no hay cuentas), y al entrar a una mesa eliges con cuál jugar. Para pasarlos a otro
 * dispositivo se exportan e importan como JSON.
 */
export interface PersonajeGuardado {
  id: string;
  personaje: Personaje;
  actualizado: string;
}

const CLAVE = 'mis-personajes';

/** Solo los que siguen siendo válidos (por si cambió el formato o alguien editó el almacenamiento). */
export function misPersonajes(): PersonajeGuardado[] {
  return local
    .leer<unknown[]>(CLAVE, [])
    .flatMap((x) => {
      const g = x as Partial<PersonajeGuardado>;
      const r = Personaje.safeParse(g?.personaje);
      return r.success && typeof g.id === 'string' ? [{ id: g.id, personaje: r.data, actualizado: String(g.actualizado ?? '') }] : [];
    });
}

export const personajeGuardado = (id: string) => misPersonajes().find((g) => g.id === id);

/** Guarda (o actualiza, si trae id) y devuelve el id. Sin el estado de partida: vida, condiciones, etc. */
export function guardarPersonaje(personaje: Personaje, id?: string): string {
  const { estado: _estado, ...limpio } = personaje;
  const lista = misPersonajes();
  const nuevoId = id ?? `h-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const g = { id: nuevoId, personaje: limpio as Personaje, actualizado: new Date().toISOString() };
  const i = lista.findIndex((x) => x.id === nuevoId);
  if (i >= 0) lista[i] = g;
  else lista.unshift(g);
  local.guardar(CLAVE, lista);
  return nuevoId;
}

export function borrarPersonaje(id: string) {
  local.guardar(
    CLAVE,
    misPersonajes().filter((g) => g.id !== id),
  );
}

/** El personaje listo para llevar a una mesa: sin retrato (las imágenes viven en cada campaña) ni estado. */
export function paraLaMesa(p: Personaje): Personaje {
  const { estado: _estado, ...limpio } = p;
  return { ...limpio, identidad: { ...limpio.identidad, imagen: undefined } } as Personaje;
}

/** Descarga el personaje como archivo JSON. */
export function descargarPersonaje(p: Personaje) {
  const { estado: _estado, ...limpio } = p;
  const blob = new Blob([JSON.stringify(limpio, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${p.nombre.replace(/[^\p{L}\p{N}]+/gu, '-').toLowerCase() || 'personaje'}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
