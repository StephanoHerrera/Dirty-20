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

/** Tira una fórmula como "2d6+3" o "1d8+1d4-1". En crítico se duplican los dados (no el modificador). */
export function tirarFormula(formula: string, azar: Azar, critico = false): { total: number; dados: number[]; texto: string } {
  const limpia = formula.replace(/\s+/g, '').replace(/−/g, '-').toLowerCase();
  if (!/^[+-]?(\d*d\d+|\d+)([+-](\d*d\d+|\d+))*$/.test(limpia)) throw new Error(`Fórmula de dados inválida: ${formula}`);
  const terminos = limpia.match(/[+-]?(\d*d\d+|\d+)/g) ?? [];
  let total = 0;
  const dados: number[] = [];
  const partes: string[] = [];
  for (const t of terminos) {
    const signo = t.startsWith('-') ? -1 : 1;
    const cuerpo = t.replace(/^[+-]/, '');
    const m = cuerpo.match(/^(\d*)d(\d+)$/);
    if (m) {
      const cantidad = (Number(m[1] || 1)) * (critico ? 2 : 1);
      const caras = Number(m[2]);
      if (cantidad > 40 || ![2, 3, 4, 6, 8, 10, 12, 20, 100].includes(caras)) throw new Error(`Dados fuera de rango: ${t}`);
      const xs = Array.from({ length: cantidad }, () => azar(caras));
      dados.push(...xs);
      total += signo * xs.reduce((s, x) => s + x, 0);
      partes.push(`${signo < 0 ? '− ' : partes.length ? '+ ' : ''}(${xs.join(' + ')})`);
    } else {
      total += signo * Number(cuerpo);
      partes.push(`${signo < 0 ? '−' : '+'} ${cuerpo}`);
    }
  }
  return { total: Math.max(0, total), dados, texto: `${partes.join(' ')} = ${Math.max(0, total)}` };
}
