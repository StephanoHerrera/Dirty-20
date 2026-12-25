import type { Caras } from './schemas';
import type { Personaje } from './personaje';
import type { EstadoJuego, Gasto, Tono } from './juego';
import type { Fichas, Imagen } from './imagenes';

export interface ResultadoTirada {
  formula: string; // "1d20+3 con ventaja"
  caras: Caras;
  dados: number[]; // los que cuentan
  descartados: number[]; // por ventaja/desventaja
  modificador: number;
  total: number;
  natural20: boolean;
  natural1: boolean;
  texto: string; // "14 + 3 = 17"
  etiqueta?: string;
  pedidaPorDm: boolean;
  cd?: number;
  exito?: boolean;
  /** Por qué se tiró con ventaja o desventaja: «desventaja: 🤢 envenenado». */
  razon?: string;
}

export type TipoMensaje = 'jugador' | 'narracion' | 'tirada' | 'sistema';

export interface Mensaje {
  id: number;
  tipo: TipoMensaje;
  autorId: string | null;
  autor: string;
  texto: string;
  tirada?: ResultadoTirada;
  /** Acción dirigida al DM (no charla fuera del juego). */
  accion?: boolean;
  /** Charla fuera del juego: la IA no la ve. */
  ooc?: boolean;
  personaje?: string;
  /** Tarjeta de fin de sesión. */
  resumenSesion?: ResumenSesion;
  creado: string;
}

export interface ResumenSesion {
  numero: number;
  campana: string;
  historia: string;
  frase?: string;
  xp: { nombre: string; xp: number }[];
  destacados: string[];
}

export interface JugadorPublico {
  id: string;
  nombre: string;
  color: string;
  anfitrion: boolean;
  ausente: boolean;
  conectado: boolean;
  /** Marcó «Estoy listo» en la sala de espera (antes de empezar la aventura). */
  listo: boolean;
}

/** Votación para decidir qué hace el grupo: lo que gana se manda al DM como acción del grupo. */
export interface Votacion {
  id: string;
  pregunta: string;
  opciones: string[];
  /** jugadorId → índice de la opción elegida */
  votos: Record<string, number>;
  autorId: string;
  autor: string;
}

export interface EstadoSala {
  campana: { id: string; nombre: string; tono: Tono; resumen: string; anfitrionId: string; invitacion?: string; urlPublica?: string };
  yo: string;
  jugadores: JugadorPublico[];
  personajes: PersonajeEnMesa[];
  mensajes: Mensaje[];
  imagenes: Imagen[];
  fichas: Fichas;
  juego: EstadoJuego;
  pausada: boolean;
  gasto: Gasto;
  votacion: Votacion | null;
}

export type JuegoPublico = Pick<EstadoSala, 'juego' | 'pausada' | 'gasto'>;

export interface PersonajeEnMesa {
  id: string;
  jugadorId: string;
  personaje: Personaje;
}

export interface TiradaCaracteristica {
  dados: number[];
  descartado: number;
  total: number;
}
