import { readFileSync, writeFileSync } from 'node:fs';

/**
 * Utilidades para extraer contenido del SRD 5.1 en español.
 * Entrada: el texto del PDF obtenido con `pdftotext -enc UTF-8 SRD_CC_v5.1_ES.pdf srd.txt`.
 */
export function leerLineas(ruta: string): string[] {
  return readFileSync(ruta, 'utf8')
    .replace(/\f/g, '\n')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !/^Prohibida la reventa/.test(l) && !/^Documento de referencia del sistema 5\.1\.? \d+$/.test(l));
}

export const slug = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/** Une líneas que el salto de página partió a mitad de un párrafo. */
export function unirParrafos(lineas: string[]): string[] {
  const out: string[] = [];
  for (const l of lineas) {
    const prev = out.at(-1);
    if (prev !== undefined && !/[.:;!?)”"»]$/.test(prev) && /^[a-záéíóúñü(0-9]/.test(l)) out[out.length - 1] = `${prev} ${l}`;
    else out.push(l);
  }
  return out;
}

export function guardarJson(ruta: string, datos: unknown) {
  writeFileSync(ruta, JSON.stringify(datos, null, 2) + '\n', 'utf8');
}
