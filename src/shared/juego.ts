import { z } from 'zod';

/** Estado de la partida que guarda el servidor (la única fuente de verdad). */

export const CONDICIONES = [
  'agarrado',
  'apresado',
  'asustado',
  'aturdido',
  'cegado',
  'derribado',
  'ensordecido',
  'cansancio',
  'envenenado',
  'hechizado',
  'incapacitado',
  'inconsciente',
  'invisible',
  'paralizado',
  'petrificado',
  'estable',
  'muerto',
] as const;
export type Condicion = (typeof CONDICIONES)[number];

export const MonstruoEnJuego = z.object({
  id: z.string(), // m1, m2…
  monstruoId: z.string(),
  nombre: z.string(),
  pv: z.number().int(),
  pvMax: z.number().int(),
  ca: z.number().int(),
  condiciones: z.array(z.string()).default([]),
});
export type MonstruoEnJuego = z.infer<typeof MonstruoEnJuego>;

export const TiradaPendiente = z.object({
  id: z.string(),
  personajeId: z.string(),
  jugadorId: z.string(),
  nombre: z.string(), // nombre del personaje
  tipo: z.enum(['prueba', 'salvacion', 'ataque', 'ataque_conjuro', 'muerte']),
  habilidad: z.string().optional(),
  caracteristica: z.string().optional(),
  arma: z.string().optional(),
  conjuro: z.string().optional(),
  objetivo: z.string().optional(), // id de monstruo
  cd: z.number().int().optional(),
  modo: z.enum(['normal', 'ventaja', 'desventaja']).default('normal'),
  motivo: z.string(),
  etiqueta: z.string(), // "Tira Percepción"
  bono: z.number().int(),
  /** Lo que se arriesga si falla, anunciado antes de tirar: «caes al río». */
  riesgo: z.string().optional(),
});
export type TiradaPendiente = z.infer<typeof TiradaPendiente>;

export const EntradaCombate = z.object({
  id: z.string(), // id de personaje o de monstruo
  tipo: z.enum(['pj', 'monstruo']),
  nombre: z.string(),
  iniciativa: z.number().int(),
});

export const Duracion = z.object({
  objetivo: z.string(), // id de personaje o de monstruo
  nombre: z.string(),
  condicion: z.string(),
  /** Rondas que faltan (1 minuto = 10). Fuera de combate, cada turno del DM cuenta como 10. */
  rondas: z.number().int().min(1).optional(),
  hasta: z.enum(['fin_combate', 'descanso_corto', 'descanso_largo']).optional(),
});
export type Duracion = z.infer<typeof Duracion>;

export const DIFICULTADES = ['tranquila', 'heroica', 'letal'] as const;
export const ENFOQUES = ['combate', 'misterio', 'charla', 'exploracion'] as const;
export const SesionCero = z.object({
  dificultad: z.enum(DIFICULTADES).default('heroica'),
  enfoque: z.array(z.enum(ENFOQUES)).max(4).default([]),
  /** Temas que el grupo no quiere en la historia (anónimos). */
  evitar: z.array(z.string().trim().min(1).max(60)).max(20).default([]),
});
export type SesionCero = z.infer<typeof SesionCero>;

export const EstadoJuego = z.object({
  // imagenId: lo que se muestra ahora; fondoId: imagen fija del lugar, de fondo detrás del chat.
  escena: z.object({ lugar: z.string(), objetivo: z.string(), imagenId: z.string().optional(), fondoId: z.string().optional() }).default({ lugar: 'Por comenzar', objetivo: '' }),
  monstruos: z.array(MonstruoEnJuego).default([]),
  combate: z
    .object({ ronda: z.number().int(), turno: z.number().int(), orden: z.array(EntradaCombate) })
    .nullable()
    .default(null),
  tiradasPendientes: z.array(TiradaPendiente).default([]),
  /** Resultados de tiradas que la IA aún no ha narrado. */
  resultados: z.array(z.string()).default([]),
  acciones: z.array(z.object({ jugadorId: z.string(), personaje: z.string(), jugador: z.string(), texto: z.string() })).default([]),
  sugerencias: z.array(z.string()).default([]),
  diario: z.array(z.object({ tipo: z.enum(['pista', 'personaje', 'mision']), texto: z.string() })).default([]),
  dm: z.enum(['libre', 'pensando', 'error', 'sin_presupuesto']).default('libre'),
  error: z.string().optional(),
  iniciada: z.boolean().default(false),
  turnos: z.number().int().default(0),
  turnosDesdeResumen: z.number().int().default(0),
  resumenHasta: z.number().int().default(0), // id del último mensaje incluido en el resumen
  ultimaAccion: z.record(z.string(), z.number().int()).default({}), // jugadorId → nº de turno en que actuó
  siguienteMonstruo: z.number().int().default(1),
  rapida: z.boolean().default(false),
  /** Condiciones con duración: se quitan solas al pasar las rondas o al descansar. */
  duraciones: z.array(Duracion).default([]),
  /** Lo que acordó el grupo antes de jugar. */
  sesionCero: SesionCero.default({ dificultad: 'heroica', enfoque: [], evitar: [] }),
});
export type EstadoJuego = z.infer<typeof EstadoJuego>;

export const TONOS = ['heroico', 'comico', 'oscuro'] as const;
export type Tono = (typeof TONOS)[number];
export const NOMBRE_TONO: Record<Tono, string> = { heroico: 'Heroico', comico: 'Cómico', oscuro: 'Oscuro' };

export interface Gasto {
  campana: number;
  mes: number;
  tope: number;
}
