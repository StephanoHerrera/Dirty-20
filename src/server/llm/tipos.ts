/** Interfaz común de los proveedores de IA (formato de mensajes compatible con OpenAI). */

export interface LlamadaHerramienta {
  id: string;
  nombre: string;
  argumentos: string; // JSON tal cual lo mandó el modelo
  /** Datos propios del proveedor que hay que devolver tal cual (Gemini: firma del razonamiento). */
  extra?: unknown;
}

export type ParteContenido = { type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } };

export type MensajeLLM =
  | { role: 'system'; content: string }
  | { role: 'user'; content: string | ParteContenido[] }
  | { role: 'assistant'; content: string | null; tool_calls?: { id: string; type: 'function'; function: { name: string; arguments: string }; extra_content?: unknown }[] }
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
  /** Costo real en dólares, si el proveedor lo sabe (OpenRouter lo informa; los gratuitos cuestan 0). */
  usd?: number;
}

export interface PeticionLLM {
  mensajes: MensajeLLM[];
  herramientas?: DefinicionHerramienta[];
  maxTokens: number;
  json?: boolean;
  /** Recibe el texto de la respuesta conforme llega. */
  alTexto?: (delta: string) => void;
  /** Se llama si una IA falló a media respuesta y otra la va a rehacer: hay que borrar lo recibido. */
  alReiniciar?: () => void;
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
    /** Si conviene dejar descansar a este proveedor y usar el de respaldo (límite, caída, clave o saldo). */
    public descansar = reintentable,
  ) {
    super(message);
  }
}
