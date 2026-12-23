import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  root: 'src/client',
  plugins: [react(), tailwindcss()],
  // El contenido del SRD (conjuros) pesa ~200 KB comprimido: aceptable para una mesa privada.
  build: { outDir: '../../dist/client', emptyOutDir: true, chunkSizeWarningLimit: 1000 },
});
