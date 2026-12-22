import { describe, expect, it } from 'vitest';
import { tirar, type Azar } from '../src/shared/dice';
import { PeticionTirada } from '../src/shared/schemas';
import { azarCrypto } from '../src/server/game/sala';

/** Azar de prueba: devuelve los valores en orden. */
const fijo = (...valores: number[]): Azar => {
  let i = 0;
  return () => valores[i++];
};
const p = (x: Partial<PeticionTirada>) => PeticionTirada.parse({ cantidad: 1, caras: 20, ...x });

describe('dados', () => {
  it('suma el modificador y desglosa el resultado', () => {
    const r = tirar(p({ modificador: 3 }), fijo(14));
    expect(r.total).toBe(17);
    expect(r.texto).toBe('14 + 3 = 17');
    expect(r.formula).toBe('1d20+3');
    expect(r.pedidaPorDm).toBe(false);
  });

  it('suma varios dados', () => {
    const r = tirar(p({ cantidad: 3, caras: 6, modificador: -1 }), fijo(2, 5, 6));
    expect(r.dados).toEqual([2, 5, 6]);
    expect(r.total).toBe(12);
    expect(r.texto).toBe('(2 + 5 + 6) − 1 = 12');
  });

  it('ventaja se queda con el mayor y desventaja con el menor', () => {
    const v = tirar(p({ modo: 'ventaja' }), fijo(4, 17));
    expect(v.dados).toEqual([17]);
    expect(v.descartados).toEqual([4]);
    const d = tirar(p({ modo: 'desventaja' }), fijo(4, 17));
    expect(d.dados).toEqual([4]);
    expect(d.descartados).toEqual([17]);
  });

  it('detecta 20 y 1 naturales solo en 1d20', () => {
    expect(tirar(p({ modificador: 5 }), fijo(20)).natural20).toBe(true);
    expect(tirar(p({}), fijo(1)).natural1).toBe(true);
    expect(tirar(p({ caras: 100 }), fijo(20)).natural20).toBe(false);
    expect(tirar(p({ cantidad: 2 }), fijo(20, 3)).natural20).toBe(false);
  });

  it('rechaza peticiones inválidas', () => {
    expect(PeticionTirada.safeParse({ cantidad: 1, caras: 7 }).success).toBe(false);
    expect(PeticionTirada.safeParse({ cantidad: 0, caras: 6 }).success).toBe(false);
    expect(PeticionTirada.safeParse({ cantidad: 2, caras: 20, modo: 'ventaja' }).success).toBe(false);
    expect(PeticionTirada.safeParse({ cantidad: 1, caras: 6, modo: 'ventaja' }).success).toBe(false);
  });

  it('el azar del servidor cubre todo el rango y nada fuera de él', () => {
    const vistos = new Set<number>();
    for (let i = 0; i < 2000; i++) {
      const n = azarCrypto(6);
      expect(n).toBeGreaterThanOrEqual(1);
      expect(n).toBeLessThanOrEqual(6);
      vistos.add(n);
    }
    expect(vistos.size).toBe(6);
  });
});
