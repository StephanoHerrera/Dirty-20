import { z } from 'zod';

try {
  // MESA_ENV permite usar otro archivo de configuración (lo usa el lanzador).
  process.loadEnvFile(process.env.MESA_ENV || '.env');
} catch {
  // Sin .env: se usan las variables del sistema.
}

const Env = z.object({
  APP_PASSWORD: z.string().min(1, 'Falta APP_PASSWORD. Copia .env.example a .env y ponle una contraseña.'),
  PORT: z.coerce.number().int().default(3000),
  NODE_ENV: z.string().default('development'),
  DATA_DIR: z.string().default('data'),
  LLM_PROVIDER: z.enum(['mock', 'openai']).default('mock'),
  LLM_BASE_URL: z.string().default('https://api.deepseek.com'),
  LLM_MODEL: z.string().default('deepseek-flash'),
  LLM_API_KEY: z.string().default(''),
  MAX_USD_MES: z.coerce.number().positive().default(3),
  /** Precios en US$ por millón de tokens, para modelos que no son DeepSeek (vacío = automático). */
  LLM_PRECIO_ENTRADA: z.coerce.number().min(0).optional(),
  LLM_PRECIO_CACHE: z.coerce.number().min(0).optional(),
  LLM_PRECIO_SALIDA: z.coerce.number().min(0).optional(),
  /** IA de respaldo y de emergencia: se usan, en ese orden, si la principal falla o llega a su límite. */
  LLM_RESPALDO_BASE_URL: z.string().optional(),
  LLM_RESPALDO_MODEL: z.string().optional(),
  LLM_RESPALDO_API_KEY: z.string().optional(),
  LLM_SALVAVIDAS_BASE_URL: z.string().optional(),
  LLM_SALVAVIDAS_MODEL: z.string().optional(),
  LLM_SALVAVIDAS_API_KEY: z.string().optional(),
  /** Dirección fija con la que entran tus amigos (Tailscale Funnel), p. ej. https://mi-pc.tailnet.ts.net */
  URL_PUBLICA: z.string().url().optional(),
  /** Máximo de jugadores por campaña. */
  MAX_JUGADORES: z.coerce.number().int().min(1).max(20).default(8),
});
export type Config = z.infer<typeof Env>;

export function leerConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const limpio = Object.fromEntries(Object.entries(env).filter(([, v]) => v !== ''));
  const r = Env.safeParse(limpio);
  if (!r.success) {
    console.error('\nConfiguración inválida:\n' + r.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`).join('\n') + '\n');
    process.exit(1);
  }
  return r.data;
}
