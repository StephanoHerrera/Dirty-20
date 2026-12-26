/**
 * Dados en 3D dibujados en un lienzo 2D, sin bibliotecas: se proyectan los poliedros y se pintan
 * solo las caras que miran al frente (son convexos, no hace falta ordenar nada).
 */
type V = [number, number, number];
type M = [V, V, V];

const suma = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const resta = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const por = (a: V, k: number): V => [a[0] * k, a[1] * k, a[2] * k];
const punto = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cruz = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const largo = (a: V) => Math.hypot(...a);
const unidad = (a: V): V => por(a, 1 / (largo(a) || 1));
const aplicar = (m: M, v: V): V => [punto(m[0], v), punto(m[1], v), punto(m[2], v)];
const columna = (m: M, i: number): V => [m[0][i], m[1][i], m[2][i]];
const producto = (a: M, b: M): M => a.map((f) => [punto(f, columna(b, 0)), punto(f, columna(b, 1)), punto(f, columna(b, 2))]) as M;

/** Giro de `ang` radianes alrededor de un eje. */
function giro([x, y, z]: V, ang: number): M {
  const c = Math.cos(ang);
  const s = Math.sin(ang);
  const t = 1 - c;
  return [
    [t * x * x + c, t * x * y - s * z, t * x * z + s * y],
    [t * x * y + s * z, t * y * y + c, t * y * z - s * x],
    [t * x * z - s * y, t * y * z + s * x, t * z * z + c],
  ];
}

/* ---------- Poliedros ---------- */

interface Cara {
  vs: number[];
  centro: V;
  normal: V;
  /** Ejes del número pintado en la cara: derecha y abajo. */
  der: V;
  abajo: V;
  radio: number;
}
interface Solido {
  vertices: V[];
  caras: Cara[];
}

/** Encuentra las caras de un poliedro convexo a partir de sus vértices. */
function armar(puntos: V[], arriba: 'vertice' | 'arista' | 'punta'): Solido {
  const max = Math.max(...puntos.map(largo));
  const vertices = puntos.map((p) => por(p, 1 / max));
  const caras: Cara[] = [];
  const vistas = new Set<string>();
  for (let i = 0; i < vertices.length; i++)
    for (let j = i + 1; j < vertices.length; j++)
      for (let k = j + 1; k < vertices.length; k++) {
        let n = cruz(resta(vertices[j], vertices[i]), resta(vertices[k], vertices[i]));
        if (largo(n) < 1e-6) continue;
        n = unidad(n);
        let d = punto(n, vertices[i]);
        if (d < 0) {
          n = por(n, -1);
          d = -d;
        }
        if (vertices.some((p) => punto(n, p) > d + 1e-4)) continue;
        const enPlano = vertices.flatMap((p, x) => (Math.abs(punto(n, p) - d) < 1e-3 ? [x] : []));
        const clave = enPlano.join();
        if (vistas.has(clave)) continue;
        vistas.add(clave);
        const centro = por(enPlano.reduce<V>((a, x) => suma(a, vertices[x]), [0, 0, 0]), 1 / enPlano.length);
        const e1 = unidad(resta(vertices[enPlano[0]], centro));
        const e2 = cruz(n, e1);
        const vs = enPlano
          .map((x) => ({ x, a: Math.atan2(punto(resta(vertices[x], centro), e2), punto(resta(vertices[x], centro), e1)) }))
          .sort((a, b) => a.a - b.a)
          .map((o) => o.x);
        const p = (x: number) => vertices[vs[x % vs.length]];
        // La punta de la cara: un vértice, el centro de una arista, o el vértice más lejano (d10).
        const tope = arriba === 'arista' ? por(suma(p(0), p(1)), 0.5) : arriba === 'punta' ? [...vs.map((x) => vertices[x])].sort((a, b) => Math.abs(b[2]) - Math.abs(a[2]))[0] : p(0);
        const abajo = por(unidad(resta(tope, centro)), -1);
        const radio = Math.min(...vs.map((_, x) => largo(cruz(resta(centro, p(x)), unidad(resta(p(x + 1), p(x)))))));
        caras.push({ vs, centro, normal: n, der: cruz(abajo, n), abajo, radio });
      }
  return { vertices, caras };
}

const F = (1 + Math.sqrt(5)) / 2;
const signos = [-1, 1];
const ciclos = (a: number, b: number, c: number): V[] => [
  [a, b, c],
  [c, a, b],
  [b, c, a],
];
const VERTICES: Record<number, () => [V[], 'vertice' | 'arista' | 'punta']> = {
  4: () => [[[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]], 'vertice'],
  6: () => [signos.flatMap((x) => signos.flatMap((y) => signos.map((z): V => [x, y, z]))), 'arista'],
  8: () => [signos.flatMap((s): V[] => ciclos(s, 0, 0)), 'vertice'],
  10: () => {
    // Trapezoedro pentagonal: h y H en la proporción que deja planas sus diez caras.
    const h = 0.105;
    const H = (h * (1 + Math.cos(Math.PI / 5))) / (1 - Math.cos(Math.PI / 5));
    return [[[0, 0, H], [0, 0, -H], ...Array.from({ length: 10 }, (_, k): V => [Math.cos((k * Math.PI) / 5), Math.sin((k * Math.PI) / 5), k % 2 ? h : -h])], 'punta'];
  },
  12: () => [[...signos.flatMap((x) => signos.flatMap((y) => signos.map((z): V => [x, y, z]))), ...signos.flatMap((a) => signos.flatMap((b) => ciclos(0, a / F, b * F)))], 'vertice'],
  20: () => [signos.flatMap((a) => signos.flatMap((b) => ciclos(0, a, b * F))), 'vertice'],
};
const solidos = new Map<number, Solido>();
function solidoDe(caras: number): Solido {
  const tipo = caras === 100 ? 10 : caras in VERTICES ? caras : 20;
  let s = solidos.get(tipo);
  if (!s) solidos.set(tipo, (s = armar(...VERTICES[tipo]())));
  return s;
}

/* ---------- Dibujo ---------- */

export const COLOR_DADO: Record<number, string> = { 4: '#0d8b8f', 6: '#2c78c4', 8: '#2f9159', 10: '#c7437f', 12: '#d75f1d', 20: '#6d45bd', 100: '#b67c0c' };
const LUZ = unidad([0.42, -0.72, 0.74]);
const rgb = (hex: string): V => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as V;
const mezcla = (a: V, b: V, t: number) => `rgb(${a.map((x, i) => Math.round(x + (b[i] - x) * t)).join(' ')})`;

/** Orientación en la que la cara `i` mira al frente con su número derecho, apenas ladeada. */
function deFrente(s: Solido, i: number): M {
  const c = s.caras[i];
  return producto(producto(giro([1, 0, 0], 0.2), giro([0, 1, 0], -0.24)), [c.der, c.abajo, c.normal]);
}

function pintarDado(g: CanvasRenderingContext2D, s: Solido, numeros: (string | number)[], m: M, cx: number, cy: number, r: number, color: string) {
  const base = rgb(color);
  const proyectar = (v: V) => {
    const k = 4.2 / (4.2 - v[2]);
    return [cx + v[0] * k * r, cy + v[1] * k * r] as const;
  };
  const vs = s.vertices.map((v) => aplicar(m, v));
  s.caras.forEach((c, i) => {
    const n = aplicar(m, c.normal);
    const centro = aplicar(m, c.centro);
    if (punto(n, unidad(resta([0, 0, 4.2], centro))) <= 0) return;
    const luz = Math.max(0, punto(n, LUZ));
    g.beginPath();
    c.vs.forEach((x, k) => {
      const [px, py] = proyectar(vs[x]);
      if (k) g.lineTo(px, py);
      else g.moveTo(px, py);
    });
    g.closePath();
    g.fillStyle = luz < 0.62 ? mezcla([28, 18, 48], base, 0.42 + luz * 0.93) : mezcla(base, [255, 255, 255], (luz - 0.62) * 0.72);
    g.fill();
    g.lineWidth = Math.max(1, r * 0.028);
    g.lineJoin = 'round';
    g.strokeStyle = 'rgb(255 255 255 / 0.55)';
    g.stroke();
    // El número, pintado sobre la cara: se deforma con ella.
    const frente = n[2];
    if (frente < 0.22) return;
    const [x0, y0] = proyectar(centro);
    const [x1, y1] = proyectar(suma(centro, por(aplicar(m, c.der), 0.4)));
    const [x2, y2] = proyectar(suma(centro, por(aplicar(m, c.abajo), 0.4)));
    const texto = String(numeros[i]);
    g.save();
    g.transform((x1 - x0) / 40, (y1 - y0) / 40, (x2 - x0) / 40, (y2 - y0) / 40, x0, y0);
    g.font = `800 ${c.radio * 100 * (texto.length > 2 ? 0.95 : texto.length > 1 ? 1.22 : 1.42)}px "Texturina Mesa", Georgia, serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = `rgb(255 255 255 / ${Math.min(1, 0.35 + frente)})`;
    g.fillText(texto, 0, c.radio * 6);
    g.restore();
  });
}

/** Números de las caras, con el resultado en la cara que queda al frente. */
function numerar(s: Solido, caras: number, valor: number) {
  const xs: (string | number)[] = s.caras.map((_, i) => (caras === 100 ? i * 10 || 100 : i + 1));
  const frente = 0;
  const donde = xs.indexOf(valor);
  if (donde > 0) xs[donde] = xs[frente];
  xs[frente] = valor;
  return { xs, frente };
}

/** Prepara el lienzo para pantallas de alta densidad y devuelve su tamaño en píxeles CSS. */
function preparar(lienzo: HTMLCanvasElement) {
  const g = lienzo.getContext('2d');
  const { clientWidth: w, clientHeight: h } = lienzo;
  const d = Math.min(2, devicePixelRatio || 1);
  if (lienzo.width !== w * d) lienzo.width = w * d;
  if (lienzo.height !== h * d) lienzo.height = h * d;
  g?.setTransform(d, 0, 0, d, 0, 0);
  return { g, w, h };
}

export interface DadoLanzado {
  caras: number;
  valor: number;
  /** El que no cuenta (con ventaja o desventaja): cae y se apaga. */
  descartado?: boolean;
}

const salida = (t: number) => 1 - (1 - t) ** 3;

/**
 * Lanza los dados: entran rodando desde la izquierda, rebotan y se detienen en su resultado.
 * Devuelve una función para cancelar.
 */
export function lanzarDados(lienzo: HTMLCanvasElement, dados: DadoLanzado[], o: { color?: string; especial?: 'veinte' | 'uno' | null; quieto?: boolean; alCaer?: () => void }): () => void {
  const { g, w, h } = preparar(lienzo);
  if (!g) return () => {};
  const n = dados.length;
  const r = Math.min(h * 0.36, (w / n) * 0.44, 92);
  const DURA = 900;
  const piezas = dados.map((d, i) => {
    const s = solidoDe(d.caras);
    const { xs, frente } = numerar(s, d.caras, d.valor);
    // Cada dado gira distinto, pero siempre termina con su resultado al frente.
    const eje = unidad([0.55 + 0.3 * Math.sin(i * 2.1), 1, 0.35 * Math.cos(i * 1.7)]);
    return { d, s, xs, fin: deFrente(s, frente), eje, vueltas: 9 + (i % 3) * 1.6, x: w / 2 + (i - (n - 1) / 2) * Math.min(r * 2.15, w / n), espera: i * 70 };
  });
  const chispas = Array.from({ length: o.especial === 'veinte' ? 34 : 0 }, (_, i) => ({ a: (i / 34) * Math.PI * 2 + (i % 5) * 0.13, v: 0.6 + ((i * 37) % 60) / 100, t: 2 + (i % 4) }));
  let cuadro = 0;
  let aviso = false;
  const t0 = performance.now();
  const pintar = (ahora: number) => {
    const t = o.quieto ? 1e6 : ahora - t0;
    g.clearRect(0, 0, w, h);
    const total = DURA + piezas[n - 1].espera;
    const tras = Math.max(0, t - total);
    const cy = h * 0.52;
    for (const p of piezas) {
      const k = Math.min(1, Math.max(0, (t - p.espera) / DURA));
      if (!k && !o.quieto) continue;
      const e = salida(k);
      const x = p.x - (1 - e) * w * 0.72;
      const alto = Math.abs(Math.cos(k * Math.PI * 2.5)) * (1 - k) ** 1.6 * h * 0.42;
      const apagado = p.d.descartado ? Math.min(1, tras / 260) : 0;
      const temblor = o.especial === 'uno' && tras < 420 ? Math.sin(tras / 22) * 7 * (1 - tras / 420) : 0;
      const tam = r * (1 - apagado * 0.28) * (tras && !p.d.descartado ? 1 + 0.09 * Math.exp(-tras / 90) * Math.cos(tras / 40) : 1);
      // Sombra en la mesa: más chica y tenue cuando el dado va en el aire.
      g.save();
      g.globalAlpha = 0.28 * (1 - (alto / h) * 1.4) * (1 - apagado * 0.6);
      g.fillStyle = '#2c2536';
      g.beginPath();
      g.ellipse(x + r * 0.08, cy + r * 1.02, tam * (0.86 - (alto / h) * 0.5), tam * 0.17, 0, 0, Math.PI * 2);
      g.fill();
      g.restore();
      g.save();
      g.globalAlpha = 1 - apagado * 0.62;
      const m = producto(giro(p.eje, -(1 - e) * p.vueltas), p.fin);
      const color = p.d.descartado && apagado ? '#8a8296' : (o.especial && !p.d.descartado && tras ? (o.especial === 'veinte' ? '#e09a12' : '#b4233a') : (o.color ?? COLOR_DADO[p.d.caras] ?? COLOR_DADO[20]));
      pintarDado(g, p.s, p.xs, m, x + temblor, cy - alto, tam, color);
      g.restore();
    }
    if (tras && chispas.length && tras < 900) {
      const k = tras / 900;
      const px = piezas.find((p) => !p.d.descartado)?.x ?? w / 2;
      for (const c of chispas) {
        const dist = salida(k) * h * 0.62 * c.v + r * 0.7;
        g.globalAlpha = 1 - k;
        g.fillStyle = c.t % 2 ? '#f3b431' : '#fff0b8';
        g.beginPath();
        g.arc(px + Math.cos(c.a) * dist, cy + Math.sin(c.a) * dist * 0.8 + k * k * 26, c.t * (1 - k * 0.6), 0, Math.PI * 2);
        g.fill();
      }
      g.globalAlpha = 1;
    }
    if (t >= total && !aviso) {
      aviso = true;
      o.alCaer?.();
    }
    if (!o.quieto && t < total + 950) cuadro = requestAnimationFrame(pintar);
  };
  cuadro = requestAnimationFrame(pintar);
  return () => cancelAnimationFrame(cuadro);
}

/** Un dado que gira despacio, esperando a que lo tiren. `prisa` lo acelera al tocarlo. */
export function dadoEnEspera(lienzo: HTMLCanvasElement, caras: number, o: { color?: string; quieto?: boolean }): { prisa: () => void; parar: () => void } {
  const { g, w, h } = preparar(lienzo);
  const s = solidoDe(caras);
  const xs = s.caras.map((_, i) => i + 1);
  let cuadro = 0;
  let ang = 0;
  let v = 0.0009;
  let antes = performance.now();
  const pintar = (ahora: number) => {
    const dt = Math.min(60, ahora - antes);
    antes = ahora;
    ang += dt * v;
    if (g) {
      g.clearRect(0, 0, w, h);
      const m = producto(giro([0.35, 0.94, 0], ang), deFrente(s, s.caras.length - 1));
      pintarDado(g, s, xs, m, w / 2, h / 2, Math.min(w, h) * 0.46, o.color ?? COLOR_DADO[caras] ?? COLOR_DADO[20]);
    }
    if (!o.quieto) cuadro = requestAnimationFrame(pintar);
  };
  cuadro = requestAnimationFrame(pintar);
  return { prisa: () => (v = 0.022), parar: () => cancelAnimationFrame(cuadro) };
}
