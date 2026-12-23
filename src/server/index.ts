import { join } from 'node:path';
import { leerConfig } from './config';
import { abrirDB } from './db';
import { crearApp } from './app';

const config = leerConfig();
const db = abrirDB(join(config.DATA_DIR, 'app.db'));
const produccion = config.NODE_ENV === 'production';

// En producción solo se registran advertencias y errores (la ventana del lanzador queda limpia).
const { app } = await crearApp({ config, db, cliente: produccion ? 'estatico' : 'vite', logger: produccion ? { level: 'warn' } : false });

await app.listen({ port: config.PORT, host: '0.0.0.0' });
console.log(`\n  Mesa lista en http://localhost:${config.PORT}  ·  DM: ${config.LLM_PROVIDER === 'mock' ? 'simulado' : config.LLM_MODEL}\n`);

for (const senal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(senal, async () => {
    await app.close();
    db.close();
    process.exit(0);
  });
}
