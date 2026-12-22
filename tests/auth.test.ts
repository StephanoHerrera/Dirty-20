import { describe, expect, it } from 'vitest';
import { hashPin, LimiteIntentos, verificarPin } from '../src/server/auth';

describe('PIN', () => {
  it('se guarda con hash y sal distinta cada vez', () => {
    const a = hashPin('1234');
    const b = hashPin('1234');
    expect(a).not.toContain('1234');
    expect(a).not.toBe(b);
    expect(verificarPin('1234', a)).toBe(true);
    expect(verificarPin('4321', a)).toBe(false);
    expect(verificarPin('1234', 'basura')).toBe(false);
  });
});

describe('límite de intentos', () => {
  it('bloquea tras el máximo y se libera al pasar la ventana', () => {
    let t = 0;
    const l = new LimiteIntentos(3, 60_000, () => t);
    for (let i = 0; i < 3; i++) l.fallo('x');
    expect(l.bloqueado('x')).toBe(true);
    expect(l.bloqueado('y')).toBe(false);
    expect(l.minutosRestantes('x')).toBe(1);
    t = 60_001;
    expect(l.bloqueado('x')).toBe(false);
  });

  it('limpiar borra los fallos', () => {
    const l = new LimiteIntentos(2);
    l.fallo('x');
    l.limpiar('x');
    l.fallo('x');
    expect(l.bloqueado('x')).toBe(false);
  });
});
