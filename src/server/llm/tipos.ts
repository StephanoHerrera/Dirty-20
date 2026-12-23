/** Interfaz común de los proveedores de IA (formato de mensajes compatible con OpenAI). */

export interface LlamadaHerramienta {
  id: string;
  nombre: string;
  argumentos: string; // JSON tal cual lo mandó el modelo
}

export type ParteContenido = { type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } };

export type MensajeLLM =
  | { role: 'system'; content: string }
  | { role: 'user'; content: string | ParteContenido[] }
  | { role: 'assistant'; content: string | null; tool_calls?: { id: string; type: 'function'; function: { name: string; arguments: string } }[] }
  | { role: 'tool'; tool_call_id: string; content: string };

export interface DefinicionHerramienta {
  type: 'function';
  function: { name: string; description: string; parameters: Record<string, unknown> };
}

export interface Uso {
  cacheHit: number;
  cacheMiss: number;
  salida: number;
}

export interface RespuestaLLM {
  contenido: string;
  llamadas: LlamadaHerramienta[];
  uso: Uso;
  modelo: string;
}

export interface PeticionLLM {
  mensajes: MensajeLLM[];
  herramientas?: DefinicionHerramienta[];
  maxTokens: number;
  json?: boolean;
  /** Recibe el texto de la respuesta conforme llega. */
  alTexto?: (delta: string) => void;
  signal?: AbortSignal;
}

export interface ProveedorLLM {
  nombre: string;
  completar(p: PeticionLLM): Promise<RespuestaLLM>;
}

/** Error de la API que se puede reintentar (red, 429, 5xx). El mensaje nunca incluye la clave. */
export class ErrorLLM extends Error {
  constructor(
    message: string,
    public reintentable = true,
  ) {
    super(message);
  }
}
