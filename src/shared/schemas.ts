import { z } from 'zod';

/** Esquemas Zod de todo lo que llega del cliente. Compartidos por servidor y cliente. */

export const PIN = z
  .string()
  .regex(/^\d{4,8}$/, 'El PIN debe tener de 4 a 8 números');

export const NombreJugador = z
  .string()
  .trim()
  .min(1, 'Escribe tu nombre')
  .max(24, 'Máximo 24 letras');

export const AccesoBody = z.object({ password: z.string().min(1).max(200) });

export const CrearCampanaBody = z.object({
  nombre: z.string().trim().min(1, 'Ponle nombre a la campaña').max(60),
  jugador: NombreJugador,
  pin: PIN,
  aventura: z.string().max(40).optional(),
  tono: z.enum(['heroico', 'comico', 'oscuro']).default('heroico'),
  rapida: z.boolean().default(false),
  /** Personaje de «Mis personajes» con el que juega el anfitrión. */
  personaje: z.unknown().optional(),
  /** Idea para la "Aventura sorpresa" (la genera la IA). */
  idea: z.string().trim().min(10, 'Cuenta un poco más de tu idea').max(500).optional(),
  /** Bosquejo de aventura escrito por el grupo (texto libre o JSON con la estructura del juego). */
  bosquejo: z.string().trim().min(30, 'El bosquejo es muy corto').max(15000, 'El bosquejo es muy largo (máximo 15 000 caracteres)').optional(),
});

export const EntrarBody = z.object({
  nombre: NombreJugador,
  pin: PIN,
  invitacion: z.string().max(64).optional(),
  /** Personaje de «Mis personajes» con el que quiere jugar (se valida como cualquier otro). */
  personaje: z.unknown().optional(),
});

export const CARAS = [4, 6, 8, 10, 12, 20, 100] as const;
export type Caras = (typeof CARAS)[number];

export const PeticionTirada = z
  .object({
    cantidad: z.number().int().min(1).max(20),
    caras: z.literal(CARAS),
    modificador: z.number().int().min(-30).max(30).default(0),
    modo: z.enum(['normal', 'ventaja', 'desventaja']).default('normal'),
    etiqueta: z.string().trim().max(40).optional(),
  })
  .refine((t) => t.modo === 'normal' || (t.cantidad === 1 && t.caras === 20), {
    message: 'Ventaja y desventaja solo aplican a 1d20',
  });
export type PeticionTirada = z.infer<typeof PeticionTirada>;

export const MensajeChat = z.object({ texto: z.string().trim().min(1).max(1000) });
