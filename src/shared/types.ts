import type { Caras } from './schemas';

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
}

export type TipoMensaje = 'jugador' | 'narracion' | 'tirada' | 'sistema';

export interface Mensaje {
  id: number;
  tipo: TipoMensaje;
  autorId: string | null;
  autor: string;
  texto: string;
  tirada?: ResultadoTirada;
  creado: string;
}

export interface JugadorPublico {
  id: string;
  nombre: string;
  color: string;
  anfitrion: boolean;
  ausente: boolean;
  conectado: boolean;
}

export interface EstadoSala {
  campana: { id: string; nombre: string; invitacion?: string };
  yo: string;
  jugadores: JugadorPublico[];
  mensajes: Mensaje[];
}
