import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { brotliCompressSync, gzipSync } from 'node:zlib';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/**
 * Deja junto a cada archivo su versión comprimida (.br y .gz); el servidor manda la que entienda el
 * navegador. El código pesa así la cuarta parte: se nota al entrar con datos móviles.
 */
const comprimir = (): Plugin => ({
  name: 'comprimir',
  apply: 'build',
  writeBundle(opciones, archivos) {
    for (const nombre of Object.keys(archivos).filter((n) => /\.(js|css|html)$/.test(n))) {
      const ruta = resolve(opciones.dir!, nombre);
      const datos = readFileSync(ruta);
      writeFileSync(`${ruta}.br`, brotliCompressSync(datos));
      writeFileSync(`${ruta}.gz`, gzipSync(datos, { level: 9 }));
    }
  },
});

export default defineConfig({
  root: 'src/client',
  plugins: [react(), tailwindcss(), comprimir()],
  // El contenido del SRD (conjuros) pesa ~200 KB comprimido: aceptable para una mesa privada.
  build: { outDir: '../../dist/client', emptyOutDir: true, chunkSizeWarningLimit: 1200 },
});
