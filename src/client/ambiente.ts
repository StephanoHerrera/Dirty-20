import type { EstadoJuego } from '../shared/juego';

/**
 * «La interfaz viaja con el grupo»: del nombre del lugar sale un paisaje (bosque, cripta, puerto…)
 * y de ahí el color de toda la mesa. En combate, el cielo y los colores se ponen al rojo.
 */
export type Motivo =
  | 'campamento'
  | 'camino'
  | 'molino'
  | 'aldea'
  | 'bosque'
  | 'torre'
  | 'montana'
  | 'nieve'
  | 'puerto'
  | 'cueva'
  | 'taberna'
  | 'ritual'
  | 'ruinas'
  | 'pantano'
  | 'desierto'
  | 'feria';

export type Hora = 'dia' | 'atardecer' | 'noche';

export interface Paleta {
  /** Cielo, de arriba hacia el horizonte. */
  cielo: [string, string, string];
  astro: string;
  nube: string;
  lejos: string;
  lejosLuz: string;
  medio: string;
  medioLuz: string;
  cerca: string;
  cercaLuz: string;
  /** Lo que se construye: muros, piedra, madera. */
  muro: string;
  muroSombra: string;
  techo: string;
  techoLuz: string;
  /** Matiz (0–360) y croma del color de la mesa: barras, bordes y fondo (oklch). */
  h: number;
  c: number;
}

export interface Ambiente {
  motivo: Motivo;
  hora: Hora;
  combate: boolean;
  paleta: Paleta;
}

const sinAcentos = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');

/** Se prueba en orden: «la cripta bajo el molino» es una cripta y «la aldea de Encinar», una aldea. */
const PISTAS: [Motivo, RegExp][] = [
  ['campamento', /campament|fogata|hoguera|vivac|acampa|por comenzar/],
  ['ritual', /ritual|circulo|altar|portal|menhir|invocaci|aquelarre/],
  ['cueva', /cripta|cueva|caverna|mazmorra|\bminas?\b|tunel|alcantarilla|catacumba|sotano|gruta|tumba|calabozo|guarida|laberinto|subterrane|\bbajo (el|la|los|las)\b/],
  ['puerto', /puerto|muelle|barco|galeon|\bmar\b|playa|costa|isla|bahia|\bfaro\b|velero|cubierta|navio|embarcadero/],
  ['molino', /molino|trigal|granja|granero|cosecha/],
  ['torre', /torre|castillo|fortaleza|muralla|palacio|alcazar|\bfuerte\b|ciudadela|atalaya|bastion/],
  ['feria', /feria|mercado|plaza|ciudad|carnaval|fiesta|tarima|bazar|barrio|\bcalles?\b/],
  ['aldea', /aldea|pueblo|\bvilla\b|caserio|poblado/],
  ['pantano', /pantano|cienaga|marisma|lodazal|manglar/],
  ['nieve', /nieve|nevad|glaciar|hielo|helad|escarcha|invierno/],
  ['desierto', /desierto|\bdunas?\b|\barenas?\b|oasis|piramide|erial/],
  ['bosque', /bosque|selva|arboleda|jungla|espesura|encinar|\bclaro\b/],
  ['ruinas', /ruinas?|templo|santuario|monasterio|columnas/],
  ['montana', /montan|cumbre|risco|desfiladero|cordillera|\bcerro|\bpico|acantilado|volcan|garganta/],
  ['taberna', /taberna|posada|cantina|cocina|biblioteca|salon|casona|\bcasa\b|mansion|\bsala\b|cuarto|habitacion|tienda|taller|panaderia|despacho|comedor|almacen/],
  ['camino', /camino|\brio\b|vado|puente|sendero|valle|pradera|campo|colina|arroyo|cruce/],
];

export function motivoDe(lugar: string): Motivo {
  const t = sinAcentos(lugar);
  return PISTAS.find(([, r]) => r.test(t))?.[0] ?? 'camino';
}

export function horaDe(texto: string): Hora {
  const t = sinAcentos(texto);
  if (/noche|nocturn|\bluna\b/.test(t)) return 'noche';
  if (/atardecer|ocaso|crepuscul/.test(t)) return 'atardecer';
  return 'dia';
}

const PIEDRA = { muro: '#c9c2d6', muroSombra: '#9d94b3', techo: '#7a5aa6', techoLuz: '#9a7bc6' };
const PUEBLO = { muro: '#fbe9cf', muroSombra: '#e3c49c', techo: '#d0584a', techoLuz: '#e97b62' };

const DIA: Record<Motivo, Paleta> = {
  camino: { cielo: ['#5fb9e6', '#a6dcee', '#fdf0c9'], astro: '#ffd76a', nube: '#ffffff', lejos: '#9fc6cf', lejosLuz: '#bcdadb', medio: '#7dbb78', medioLuz: '#a3d38b', cerca: '#4c9a62', cercaLuz: '#6cb673', ...PUEBLO, h: 215, c: 0.09 },
  molino: { cielo: ['#64b5e8', '#b2dff0', '#fff0c2'], astro: '#ffd35c', nube: '#ffffff', lejos: '#a9c9b4', lejosLuz: '#c3dcc0', medio: '#e6c25a', medioLuz: '#f4d984', cerca: '#cf9f35', cercaLuz: '#e6bd55', ...PUEBLO, h: 235, c: 0.09 },
  aldea: { cielo: ['#6cc0e8', '#b7e2ef', '#fff2d0'], astro: '#ffd76a', nube: '#ffffff', lejos: '#9cc8b8', lejosLuz: '#b8dcc8', medio: '#8cc474', medioLuz: '#addb8c', cerca: '#5ca05e', cercaLuz: '#79ba6f', ...PUEBLO, h: 165, c: 0.085 },
  bosque: { cielo: ['#7fcdb9', '#bfe8cc', '#f6f5cd'], astro: '#ffe28a', nube: '#f4fff6', lejos: '#7cbda3', lejosLuz: '#9ad1b5', medio: '#4a9a78', medioLuz: '#69b48c', cerca: '#2f7a5d', cercaLuz: '#46936f', ...PUEBLO, h: 160, c: 0.09 },
  torre: { cielo: ['#7aa9e6', '#b9cdf3', '#fde3cf'], astro: '#ffdc8a', nube: '#ffffff', lejos: '#a7aede', lejosLuz: '#c0c6ec', medio: '#8f9fcb', medioLuz: '#acb8dd', cerca: '#6a8f86', cercaLuz: '#83a89c', ...PIEDRA, h: 285, c: 0.105 },
  montana: { cielo: ['#6fa8e6', '#b5d1f3', '#fbe3da'], astro: '#ffe09a', nube: '#ffffff', lejos: '#a4b5dd', lejosLuz: '#c9d4ee', medio: '#7c93c4', medioLuz: '#9db1d9', cerca: '#5b8a8c', cercaLuz: '#75a3a2', ...PIEDRA, h: 258, c: 0.1 },
  nieve: { cielo: ['#86bdec', '#c4def5', '#fdf3f1'], astro: '#fff0c4', nube: '#ffffff', lejos: '#bcd0ea', lejosLuz: '#dbe7f5', medio: '#a3c0e0', medioLuz: '#c6daef', cerca: '#e6f0fa', cercaLuz: '#ffffff', ...PIEDRA, h: 245, c: 0.085 },
  puerto: { cielo: ['#5cc0e2', '#ade4ec', '#ffefcf'], astro: '#ffd76a', nube: '#ffffff', lejos: '#8fc9d4', lejosLuz: '#aedce1', medio: '#3fa9c4', medioLuz: '#63c1d4', cerca: '#2689ab', cercaLuz: '#46a3c0', muro: '#d8a870', muroSombra: '#a97544', techo: '#8a5a35', techoLuz: '#b07a4a', h: 222, c: 0.095 },
  cueva: { cielo: ['#4c5c9c', '#6d72b8', '#a48fcf'], astro: '#a8ecdf', nube: '#8c8fd0', lejos: '#7b7fc2', lejosLuz: '#979bd6', medio: '#6466ab', medioLuz: '#8083c4', cerca: '#4b4c8c', cercaLuz: '#6365a8', muro: '#a9a6da', muroSombra: '#7c79b6', techo: '#4b4c8c', techoLuz: '#6365a8', h: 290, c: 0.11 },
  taberna: { cielo: ['#c9743f', '#e79a55', '#f8c47a'], astro: '#ffe6a3', nube: '#f3b46e', lejos: '#b9683a', lejosLuz: '#d2834c', medio: '#99502c', medioLuz: '#bb6b3d', cerca: '#7d3f25', cercaLuz: '#9c5532', muro: '#f4d3a0', muroSombra: '#d5a46b', techo: '#7d3f25', techoLuz: '#9c5532', h: 48, c: 0.1 },
  ritual: { cielo: ['#6659b8', '#a37cce', '#f5b3c9'], astro: '#ffd9ef', nube: '#cda9e6', lejos: '#8f7fcb', lejosLuz: '#aa9cdc', medio: '#7564b4', medioLuz: '#9382cb', cerca: '#574a94', cercaLuz: '#6f61ad', muro: '#b9b0de', muroSombra: '#8478ba', techo: '#e06aa8', techoLuz: '#ff9acb', h: 318, c: 0.13 },
  ruinas: { cielo: ['#77bde0', '#bfe3e6', '#fdeccc'], astro: '#ffdf8a', nube: '#ffffff', lejos: '#a7c6bd', lejosLuz: '#c1d9cd', medio: '#8bb58a', medioLuz: '#a8cba0', cerca: '#5f9270', cercaLuz: '#7aab86', muro: '#efe3cc', muroSombra: '#c9b48f', techo: '#a98f63', techoLuz: '#cbb184', h: 185, c: 0.085 },
  pantano: { cielo: ['#8fbf9b', '#c3d9a4', '#f3ecbd'], astro: '#fff0a8', nube: '#eaf3d3', lejos: '#94b48a', lejosLuz: '#aec8a0', medio: '#6f9a6c', medioLuz: '#8bb282', cerca: '#4f7f64', cercaLuz: '#68967a', muro: '#8a7a5c', muroSombra: '#655840', techo: '#5b4d36', techoLuz: '#7a694c', h: 135, c: 0.09 },
  desierto: { cielo: ['#64b9dd', '#f8d9a0', '#ffefc9'], astro: '#fff2c2', nube: '#fff6e0', lejos: '#eebd85', lejosLuz: '#f7d3a3', medio: '#e3a060', medioLuz: '#f0b97e', cerca: '#cf8347', cercaLuz: '#e39c60', muro: '#f8dfb0', muroSombra: '#dcb074', techo: '#b9673a', techoLuz: '#d68552', h: 58, c: 0.105 },
  feria: { cielo: ['#6cc3ec', '#bfe7f2', '#fff3d0'], astro: '#ffd76a', nube: '#ffffff', lejos: '#b9b6e0', lejosLuz: '#d0cdee', medio: '#e9a9b9', medioLuz: '#f6c5cf', cerca: '#d98a72', cercaLuz: '#eaa68c', muro: '#fff0d9', muroSombra: '#ecc9a4', techo: '#e0527a', techoLuz: '#f98aa2', h: 350, c: 0.12 },
  campamento: { cielo: ['#5a6fc4', '#a58fd6', '#ffc09a'], astro: '#fff0cc', nube: '#e7b9d9', lejos: '#8b86cb', lejosLuz: '#a6a1dc', medio: '#6877b4', medioLuz: '#8492cb', cerca: '#4d7a86', cercaLuz: '#65949d', muro: '#f8d9a8', muroSombra: '#dba56a', techo: '#d8604c', techoLuz: '#f08a66', h: 272, c: 0.105 },
};

/** Mezcla dos colores (el navegador hace la cuenta, y así los cambios se animan suaves). */
const mezclar = (a: string, b: string, pct: number) => `color-mix(in oklab, ${a} ${100 - pct}%, ${b})`;

function tintar(p: Paleta, tinte: string, pct: number, resto: Partial<Paleta>): Paleta {
  const t = (c: string, extra = 0) => mezclar(c, tinte, pct + extra);
  return {
    ...p,
    lejos: t(p.lejos, 8),
    lejosLuz: t(p.lejosLuz, 4),
    medio: t(p.medio),
    medioLuz: t(p.medioLuz),
    cerca: t(p.cerca),
    cercaLuz: t(p.cercaLuz),
    muro: t(p.muro, -8),
    muroSombra: t(p.muroSombra),
    techo: t(p.techo, -8),
    techoLuz: t(p.techoLuz, -8),
    ...resto,
  };
}

const esInterior = (m: Motivo) => m === 'cueva' || m === 'taberna';

export function ambienteDe(juego: Pick<EstadoJuego, 'escena' | 'combate'>): Ambiente {
  const motivo = motivoDe(juego.escena.lugar);
  const hora = horaDe(`${juego.escena.lugar} ${juego.escena.objetivo}`);
  const combate = !!juego.combate;
  let paleta = DIA[motivo];
  if (combate)
    paleta = tintar(paleta, '#7c2740', 34, {
      cielo: esInterior(motivo) ? ['#7a2f4c', '#a8434f', '#d9704f'] : ['#8a3357', '#e05d4e', '#ffc07a'],
      astro: '#ffe3a6',
      nube: '#ffb49a',
      h: 18,
      c: 0.15,
    });
  else if (hora === 'noche' && !esInterior(motivo))
    paleta = tintar(paleta, '#33479c', 44, { cielo: ['#3c4ea6', '#6a7ccf', '#b9b2ec'], astro: '#fdf6d8', nube: '#8b98dc', h: 270, c: 0.11 });
  else if (hora === 'atardecer' && !esInterior(motivo))
    paleta = tintar(paleta, '#b0567e', 20, { cielo: ['#6f7bd0', '#f09a8f', '#ffd58f'], astro: '#fff0b8', nube: '#ffc3b4', h: 340, c: 0.11 });
  return { motivo, hora, combate, paleta };
}

/** Pinta la página (y la barra del navegador en el celular) con el color del lugar. */
export function pintarAmbiente(p: Pick<Paleta, 'h' | 'c'> | null) {
  const raiz = document.documentElement;
  if (p) {
    raiz.style.setProperty('--h', String(p.h));
    raiz.style.setProperty('--c', String(p.c));
  } else {
    raiz.style.removeProperty('--h');
    raiz.style.removeProperty('--c');
  }
  // La barra del navegador no entiende variables: se resuelve el color pintando un pixel.
  const lienzo = document.createElement('canvas');
  lienzo.width = lienzo.height = 1;
  const g = lienzo.getContext('2d');
  if (!g) return;
  g.fillStyle = getComputedStyle(raiz).getPropertyValue('--amb').trim();
  g.fillRect(0, 0, 1, 1);
  const [r, v, a] = g.getImageData(0, 0, 1, 1).data;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', `rgb(${r}, ${v}, ${a})`);
}
