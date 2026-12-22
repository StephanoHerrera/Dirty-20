import type { PeticionTirada } from './schemas';
import type { ResultadoTirada } from './types';

/** Devuelve un entero uniforme entre 1 y `caras`. En el servidor sale de `crypto`. */
export type Azar = (caras: number) => number;

export function formula(p: PeticionTirada): string {
  const mod = p.modificador ? (p.modificador > 0 ? `+${p.modificador}` : `${p.modificador}`) : '';
  const modo = p.modo === 'normal' ? '' : ` con ${p.modo}`;
  return `${p.cantidad}d${p.caras}${mod}${modo}`;
}

export function tirar(p: PeticionTirada, azar: Azar, pedidaPorDm = false): ResultadoTirada {
  let dados: number[];
  let descartados: number[] = [];
  if (p.modo !== 'normal') {
    const a = azar(20);
    const b = azar(20);
    const queda = p.modo === 'ventaja' ? Math.max(a, b) : Math.min(a, b);
    dados = [queda];
    descartados = [a === queda ? b : a];
  } else {
    dados = Array.from({ length: p.cantidad }, () => azar(p.caras));
  }
  const suma = dados.reduce((s, d) => s + d, 0);
  const total = suma + p.modificador;
  const unD20 = p.caras === 20 && p.cantidad === 1;

  let texto = dados.length > 1 ? `(${dados.join(' + ')})` : `${dados[0]}`;
  if (descartados.length) texto += ` [descarta ${descartados[0]}]`;
  if (p.modificador) texto += ` ${p.modificador > 0 ? '+' : '−'} ${Math.abs(p.modificador)}`;
  if (p.modificador || dados.length > 1) texto += ` = ${total}`;

  return {
    formula: formula(p),
    caras: p.caras,
    dados,
    descartados,
    modificador: p.modificador,
    total,
    natural20: unD20 && dados[0] === 20,
    natural1: unD20 && dados[0] === 1,
    texto,
    etiqueta: p.etiqueta,
    pedidaPorDm,
  };
}
