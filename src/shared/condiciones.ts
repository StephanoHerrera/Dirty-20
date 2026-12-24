/**
 * Ventaja y desventaja automáticas por condiciones (reglas del SRD 5.1, simplificadas para zonas).
 * Las usa el servidor al tirar y la pantalla para avisar antes de tirar, así ambos dicen lo mismo.
 */

export type Modo = 'normal' | 'ventaja' | 'desventaja';
export type TipoTirada = 'prueba' | 'salvacion' | 'ataque' | 'ataque_conjuro' | 'muerte';

export const EMOJI_CONDICION: Record<string, string> = {
  agarrado: '🤼',
  apresado: '⛓️',
  asustado: '😱',
  aturdido: '💫',
  cegado: '🙈',
  derribado: '🤕',
  ensordecido: '🙉',
  cansancio: '😩',
  envenenado: '🤢',
  hechizado: '💘',
  incapacitado: '😵',
  inconsciente: '💤',
  invisible: '👻',
  paralizado: '🧊',
  petrificado: '🗿',
  estable: '🩹',
  muerto: '💀',
};

const con = (c: string) => `${EMOJI_CONDICION[c] ?? ''} ${c}`.trim();

/** Condiciones que dejan a alguien a merced de un ataque. */
const INDEFENSO = ['aturdido', 'paralizado', 'inconsciente', 'petrificado'];

export interface Influencias {
  ventaja: string[];
  desventaja: string[];
  /** Si la salvación falla sin tirar (p. ej. paralizado contra Fuerza o Destreza). */
  fallaSola?: string;
}

/**
 * Qué condiciones influyen en una tirada.
 * @param propias condiciones de quien tira
 * @param delObjetivo condiciones del atacado (solo ataques)
 * @param caracteristica para salvaciones: 'fue', 'des'…
 */
export function influencias(tipo: TipoTirada, propias: string[], delObjetivo: string[] = [], caracteristica?: string): Influencias {
  const tiene = (c: string) => propias.includes(c);
  const r: Influencias = { ventaja: [], desventaja: [] };
  if (tipo === 'ataque' || tipo === 'ataque_conjuro') {
    for (const c of ['envenenado', 'asustado', 'cegado', 'derribado', 'apresado']) if (tiene(c)) r.desventaja.push(con(c));
    if (tiene('invisible')) r.ventaja.push(con('invisible'));
    for (const c of [...INDEFENSO, 'cegado', 'apresado', 'derribado']) if (delObjetivo.includes(c)) r.ventaja.push(`objetivo ${con(c)}`);
    if (delObjetivo.includes('invisible')) r.desventaja.push(`objetivo ${con('invisible')}`);
  } else if (tipo === 'prueba') {
    for (const c of ['envenenado', 'asustado', 'cansancio']) if (tiene(c)) r.desventaja.push(con(c));
  } else if (tipo === 'salvacion') {
    if (caracteristica === 'des' && tiene('apresado')) r.desventaja.push(con('apresado'));
    if (caracteristica === 'fue' || caracteristica === 'des') {
      const c = INDEFENSO.find(tiene);
      if (c) r.fallaSola = con(c);
    }
  }
  return { ventaja: [...new Set(r.ventaja)], desventaja: [...new Set(r.desventaja)], fallaSola: r.fallaSola };
}

/**
 * Junta el modo que pidió el DM con las influencias. Una ventaja y una desventaja se anulan,
 * sin importar cuántas haya de cada una. Devuelve también el porqué, para mostrarlo.
 */
export function combinarModo(base: Modo, inf: Pick<Influencias, 'ventaja' | 'desventaja'>): { modo: Modo; razon: string } {
  const v = [...(base === 'ventaja' ? ['pedida por el DM'] : []), ...inf.ventaja];
  const d = [...(base === 'desventaja' ? ['pedida por el DM'] : []), ...inf.desventaja];
  if (v.length && d.length) return { modo: 'normal', razon: `ventaja (${v.join(', ')}) y desventaja (${d.join(', ')}) se anulan` };
  if (v.length) return { modo: 'ventaja', razon: inf.ventaja.length ? `ventaja: ${v.join(', ')}` : '' };
  if (d.length) return { modo: 'desventaja', razon: inf.desventaja.length ? `desventaja: ${d.join(', ')}` : '' };
  return { modo: 'normal', razon: '' };
}
