import { z } from 'zod';

try {
  process.loadEnvFile();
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
});
export type Config = z.infer<typeof Env>;

export function leerConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const r = Env.safeParse(env);
  if (!r.success) {
    console.error('\nConfiguración inválida:\n' + r.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`).join('\n') + '\n');
    process.exit(1);
  }
  return r.data;
}
