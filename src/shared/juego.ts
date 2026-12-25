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
  /** A quién ataca en su turno automático: al azar, al más débil o al más fuerte. */
  tactica: z.enum(['azar', 'debil', 'fuerte']).optional(),
  /** El DM lo maneja a mano (no ataca solo en su turno). */
  manual: z.boolean().optional(),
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
  /** Quién le ayuda (le da ventaja a cambio de su acción). */
  ayuda: z.string().optional(),
  /** Salvación para no perder la concentración: si falla, se pierde el conjuro. */
  concentracion: z.boolean().optional(),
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

export const ObjetoBotin = z.object({
  nombre: z.string().max(60),
  cantidad: z.number().int().min(1).max(100),
  descripcion: z.string().max(300).optional(),
});
export type ObjetoBotin = z.infer<typeof ObjetoBotin>;

export const Recuerdo = z.object({
  tipo: z.enum(['regla', 'pnj']),
  /** Para PNJ: su nombre (se actualiza en vez de repetirse). */
  nombre: z.string().max(60).optional(),
  texto: z.string().max(200),
});
export type Recuerdo = z.infer<typeof Recuerdo>;

export const Reloj = z.object({
  nombre: z.string().max(60),
  actual: z.number().int().min(0),
  total: z.number().int().min(2).max(12),
  /** Avanza solo un paso por cada turno del DM fuera de combate (el grupo se tarda). */
  solo: z.boolean().default(false),
});
export type Reloj = z.infer<typeof Reloj>;

export const Sesion = z.object({
  numero: z.number().int().min(1),
  /** Primer mensaje de la sesión (id del último mensaje antes de empezar). */
  desdeMensaje: z.number().int().min(0),
  /** personajeId → PX al empezar la sesión. */
  xpInicio: z.record(z.string(), z.number().int()).default({}),
  /** jugadorIds que ya usaron su giro del destino esta sesión. */
  giros: z.array(z.string()).default([]),
  /** jugadorIds que ya usaron «ya lo tenía preparado» esta sesión. */
  preparados: z.array(z.string()).default([]),
});
export type Sesion = z.infer<typeof Sesion>;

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
  /** Objetos encontrados que aún no se reparten: cada quien toma lo que quiera con un toque. */
  botin: z.array(ObjetoBotin).default([]),
  /** Lo que el DM ya decidió (reglas de la mesa y cómo trataron a los PNJ), para ser consistente. */
  memoria: z.array(Recuerdo).default([]),
  /** Relojes de amenaza visibles: «⏳ El molino despierta». */
  relojes: z.array(Reloj).default([]),
  /** Alguien pidió, sin nombre, saltar lo que está pasando. */
  saltar: z.boolean().default(false),
  /** La sesión de juego actual (para el giro del destino, «ya lo tenía preparado» y el resumen final). */
  sesion: Sesion.default({ numero: 1, desdeMensaje: 0, xpInicio: {}, giros: [], preparados: [] }),
  combate: z
    .object({ ronda: z.number().int(), turno: z.number().int(), orden: z.array(EntradaCombate) })
    .nullable()
    .default(null),
  tiradasPendientes: z.array(TiradaPendiente).default([]),
  /** Resultados de tiradas que la IA aún no ha narrado. */
  resultados: z.array(z.string()).default([]),
  /** giro: un detalle del mundo que agrega un jugador (giro del destino); no cuenta como su acción. */
  acciones: z.array(z.object({ jugadorId: z.string(), personaje: z.string(), jugador: z.string(), texto: z.string(), giro: z.boolean().optional() })).default([]),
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
