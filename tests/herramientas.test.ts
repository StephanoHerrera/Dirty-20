import { describe, expect, it } from 'vitest';
import pregenerados from '../content/pregenerados.json';
import { EstadoJuego } from '../src/shared/juego';
import { Personaje, calcular, prepararPersonaje } from '../src/shared/personaje';
import { DEFINICIONES, ErrorHerramienta, ejecutar, resolverTirada, type Contexto } from '../src/server/dm/herramientas';
import { separarSugerencias } from '../src/server/dm/prompt';
import type { Jugador } from '../src/server/game/repo';

/** Contexto de prueba sin base de datos. `dados` se consumen en orden; luego siempre 10. */
function ctx(dados: number[] = []): Contexto & { mensajes: string[] } {
  const ids = ['brena', 'tobi', 'aelith'];
  const personajes = ids.map((id, i) => ({
    id: `pj${i}`,
    jugadorId: `j${i}`,
    personaje: prepararPersonaje(Personaje.parse(pregenerados.find((p) => p.id === id)!.personaje)),
  }));
  const jugadores = ['Ana', 'Beto', 'Caro'].map((nombre, i) => ({ id: `j${i}`, nombre, ausente: 0 }) as Jugador);
  const mensajes: string[] = [];
  const cola = [...dados];
  return {
    estado: EstadoJuego.parse({ iniciada: true }),
    personajes,
    jugadores,
    imagenes: [],
    azar: (caras) => Math.min(caras, cola.shift() ?? 10),
    publicar: (m) => mensajes.push(m.texto),
    mensajes,
  };
}
const run = (c: Contexto, nombre: string, args: object) => ejecutar(c, nombre, JSON.stringify(args));
const pv = (c: Contexto, i: number) => c.personajes[i].personaje.estado!.pv;

describe('validación de herramientas', () => {
  it('hay 19 herramientas con esquema JSON', () => {
    expect(DEFINICIONES.map((d) => d.function.name)).toEqual(
      expect.arrayContaining(['pedir_tirada', 'tirar_dm', 'aplicar_dano', 'curar', 'poner_condicion', 'quitar_condicion', 'dar_objeto', 'quitar_objeto', 'dar_oro', 'iniciar_combate', 'terminar_combate', 'siguiente_turno', 'mostrar_imagen', 'pedir_imagen', 'cambiar_escena', 'anotar_diario', 'dar_experiencia', 'usar_recurso', 'descansar']),
    );
    for (const d of DEFINICIONES) expect(d.function.parameters.type).toBe('object');
  });
  it('rechaza herramientas, JSON y argumentos inválidos con mensajes que ayudan a corregir', () => {
    const c = ctx();
    expect(() => run(c, 'volar', {})).toThrow(ErrorHerramienta);
    expect(() => ejecutar(c, 'curar', '{malo')).toThrow('JSON');
    expect(() => run(c, 'aplicar_dano', { objetivo: 'Breña' })).toThrow('dados o cantidad');
    expect(() => run(c, 'aplicar_dano', { objetivo: 'Nadie', cantidad: 3 })).toThrow(/Personajes: Breña Altamira/);
    expect(() => run(c, 'poner_condicion', { objetivo: 'Breña', condicion: 'feliz' })).toThrow('Argumentos inválidos');
    expect(() => run(c, 'aplicar_dano', { objetivo: 'Breña', dados: 'rm -rf' })).toThrow();
    expect(() => run(c, 'aplicar_dano', { objetivo: 'Breña', dados: '1d7' })).toThrow('fuera de rango');
  });
  it('encuentra personajes por nombre, primer nombre o jugador', () => {
    const c = ctx();
    expect(run(c, 'anotar_diario', { tipo: 'pista', texto: 'x' })).toBe('Anotado.');
    expect(run(c, 'dar_oro', { personaje: 'breña', cantidad: 5 })).toContain('15 po');
    expect(run(c, 'dar_oro', { personaje: 'Beto', cantidad: 5 })).toContain('Tobías');
  });
});

describe('vida, condiciones e inventario', () => {
  it('el daño con dados lo tira el servidor, gasta PG temporales y deja inconsciente a 0', () => {
    const c = ctx([6, 5]);
    const max = calcular(c.personajes[0].personaje).pvMax;
    run(c, 'curar', { objetivo: 'Breña', cantidad: 3, temporales: true });
    run(c, 'aplicar_dano', { objetivo: 'Breña', dados: '2d6' });
    expect(pv(c, 0)).toBe(max - (11 - 3));
    run(c, 'aplicar_dano', { objetivo: 'Breña', cantidad: 100 });
    expect(pv(c, 0)).toBe(0);
    expect(c.personajes[0].personaje.estado!.condiciones).toContain('inconsciente');
    expect(() => run(c, 'quitar_condicion', { objetivo: 'Breña', condicion: 'inconsciente' })).toThrow('curarlo');
    run(c, 'curar', { objetivo: 'Breña', dados: '1d4' });
    expect(pv(c, 0)).toBe(4);
    expect(c.personajes[0].personaje.estado!.condiciones).not.toContain('inconsciente');
    run(c, 'curar', { objetivo: 'Breña', cantidad: 200 });
    expect(pv(c, 0)).toBe(max);
  });
  it('la mitad del daño en salvación superada redondea hacia abajo', () => {
    const c = ctx([5]);
    const antes = pv(c, 2);
    run(c, 'aplicar_dano', { objetivo: 'Aelith', dados: '1d6', mitad: true });
    expect(pv(c, 2)).toBe(antes - 2);
  });
  it('condiciones', () => {
    const c = ctx();
    run(c, 'poner_condicion', { objetivo: 'Tobi', condicion: 'envenenado' });
    expect(c.personajes[1].personaje.estado!.condiciones).toEqual(['envenenado']);
    expect(() => run(c, 'quitar_condicion', { objetivo: 'Tobi', condicion: 'asustado' })).toThrow('no está asustado');
    run(c, 'quitar_condicion', { objetivo: 'Tobi', condicion: 'envenenado' });
    expect(c.personajes[1].personaje.estado!.condiciones).toEqual([]);
  });
  it('objetos y oro', () => {
    const c = ctx();
    run(c, 'dar_objeto', { personaje: 'Tobi', nombre: 'Poción de curación', cantidad: 2 });
    const pocion = c.personajes[1].personaje.equipo.find((o) => o.id === 'pocion-de-curacion')!;
    expect(pocion.cantidad).toBe(2);
    run(c, 'dar_objeto', { personaje: 'Tobi', nombre: 'Llave oxidada', descripcion: 'Abre algo' });
    expect(c.personajes[1].personaje.equipo.at(-1)).toMatchObject({ id: 'x-llave-oxidada', nombre: 'Llave oxidada' });
    run(c, 'quitar_objeto', { personaje: 'Tobi', nombre: 'poción de curación' });
    expect(pocion.cantidad).toBe(1);
    expect(() => run(c, 'quitar_objeto', { personaje: 'Tobi', nombre: 'Poción de curación', cantidad: 5 })).toThrow('solo tiene 1');
    expect(() => run(c, 'quitar_objeto', { personaje: 'Tobi', nombre: 'Espada vorpal' })).toThrow('no tiene');
    expect(() => run(c, 'dar_oro', { personaje: 'Tobi', cantidad: -100 })).toThrow('solo tiene');
    run(c, 'dar_oro', { cantidad: 30 });
    expect(c.personajes.map((p) => p.personaje.oro)).toEqual([20, 25, 20]);
  });
  it('recursos: espacios de conjuro limitados y descanso largo los recupera', () => {
    const c = ctx();
    run(c, 'usar_recurso', { personaje: 'Aelith', recurso: 'espacio-1', cantidad: 2 });
    expect(() => run(c, 'usar_recurso', { personaje: 'Aelith', recurso: 'espacio-1' })).toThrow('le quedan 0 de 2');
    expect(() => run(c, 'usar_recurso', { personaje: 'Breña', recurso: 'ki' })).toThrow('no tiene');
    run(c, 'usar_recurso', { personaje: 'Breña', recurso: 'tomar-aliento' });
    run(c, 'descansar', { tipo: 'corto' });
    expect(c.personajes[0].personaje.estado!.recursos['tomar-aliento']).toBeUndefined();
    expect(c.personajes[2].personaje.estado!.espaciosUsados).toEqual([2]);
    run(c, 'descansar', { tipo: 'largo' });
    expect(c.personajes[2].personaje.estado!.espaciosUsados).toEqual([]);
  });
  it('dormir despierta a quien quedó estable, pero no revive a los muertos', () => {
    const c = ctx();
    Object.assign(c.personajes[0].personaje.estado!, { pv: 0, condiciones: ['inconsciente', 'estable'] });
    Object.assign(c.personajes[1].personaje.estado!, { pv: 0, condiciones: ['muerto'] });
    expect(run(c, 'descansar', { tipo: 'largo' })).not.toContain('Tobi');
    expect(pv(c, 0)).toBeGreaterThan(0);
    expect(c.personajes[0].personaje.estado!.condiciones).toEqual([]);
    expect(pv(c, 1)).toBe(0);
    expect(c.personajes[1].personaje.estado!.condiciones).toEqual(['muerto']);
  });
  it('experiencia avisa cuando se puede subir de nivel', () => {
    const c = ctx();
    expect(run(c, 'dar_experiencia', { cantidad: 300 })).toContain('Pueden subir de nivel');
    expect(c.personajes.every((p) => p.personaje.xp === 300)).toBe(true);
  });
});

describe('combate y tiradas', () => {
  it('iniciar combate tira iniciativa y ordena; siguiente_turno salta a los derrotados', () => {
    // iniciativas: goblins 15+2 y 3+2, PJs: Breña 12+2, Tobi 18+3, Aelith 5+2
    const c = ctx([15, 3, 12, 18, 5]);
    run(c, 'iniciar_combate', { monstruos: [{ id: 'goblin', cantidad: 2 }] });
    expect(c.estado.combate!.orden.map((x) => `${x.nombre}:${x.iniciativa}`)).toEqual([
      'Tobías «Tobi» Ramaseca:21',
      'Goblin 1:17',
      'Breña Altamira:14',
      'Aelith Lunaverde:7',
      'Goblin 2:5',
    ]);
    expect(c.estado.monstruos.map((m) => [m.id, m.pv, m.ca])).toEqual([
      ['m1', 7, 15],
      ['m2', 7, 15],
    ]);
    run(c, 'aplicar_dano', { objetivo: 'm1', cantidad: 7 });
    const manual = { automatico: false };
    expect(run(c, 'siguiente_turno', manual)).toContain('Breña');
    run(c, 'siguiente_turno', manual);
    expect(run(c, 'siguiente_turno', manual)).toContain('Goblin 2');
    expect(run(c, 'siguiente_turno', manual)).toMatch(/Ronda 2.*Tobías/);
    expect(() => run(c, 'iniciar_combate', { monstruos: [{ id: 'dragon-rojo' }] })).toThrow('No existe el monstruo');
    run(c, 'terminar_combate', {});
    expect(c.estado.combate).toBeNull();
    expect(() => run(c, 'siguiente_turno', {})).toThrow('No hay combate');
  });

  it('un monstruo ataca: el servidor tira ataque y daño contra la CA real', () => {
    const c = ctx([10, 10, 10, 10, 17, 5]); // 4 iniciativas,, ataque 17+4=21 vs CA 19 de Breña, daño 5+2
    run(c, 'iniciar_combate', { monstruos: [{ id: 'goblin' }] });
    const antes = pv(c, 0);
    const r = run(c, 'tirar_dm', { tipo: 'ataque', monstruo: 'm1', accion: 'Cimitarra', objetivo: 'Breña' });
    expect(r).toContain('vs CA 19 → impacta');
    expect(pv(c, 0)).toBe(antes - 7);
    expect(() => run(c, 'tirar_dm', { tipo: 'ataque', monstruo: 'm1', accion: 'Bola de fuego', objetivo: 'Breña' })).toThrow('Ataques: Cimitarra, Arco corto');
  });

  it('pedir_tirada crea el botón con el bono correcto y el servidor resuelve contra la CD', () => {
    const c = ctx([12]);
    expect(() => run(c, 'pedir_tirada', { personaje: 'Tobi', tipo: 'prueba', habilidad: 'sigilo', motivo: 'x' })).toThrow('CD');
    run(c, 'pedir_tirada', { personaje: 'Tobi', tipo: 'prueba', habilidad: 'percepcion', cd: 15, motivo: 'escuchar', riesgo: 'la descubren' });
    const t = c.estado.tiradasPendientes[0];
    expect(t).toMatchObject({ etiqueta: 'Tira Percepción', bono: 5, cd: 15 });
    expect(() => run(c, 'pedir_tirada', { personaje: 'Tobi', tipo: 'salvacion', caracteristica: 'des', cd: 10, motivo: 'y' })).toThrow('ya tiene una tirada');
    const texto = resolverTirada(c, t);
    expect(texto).toContain('12 + 5 = 17');
    expect(texto).toContain('ÉXITO');
    expect(c.estado.tiradasPendientes).toEqual([]);
    expect(c.estado.resultados).toEqual([texto]);
  });

  it('ataque del jugador: impacta contra la CA del monstruo y aplica el daño del arma', () => {
    const c = ctx([10, 10, 10, 10, 14, 6]); // iniciativas, d20=14 (+5 = 19 ≥ 15), daño d8=6 +3
    run(c, 'iniciar_combate', { monstruos: [{ id: 'goblin' }] });
    expect(() => run(c, 'pedir_tirada', { personaje: 'Tobi', tipo: 'ataque', motivo: 'x' })).toThrow('objetivo');
    run(c, 'pedir_tirada', { personaje: 'Tobi', tipo: 'ataque', arma: 'estoque', objetivo: 'Goblin', motivo: 'estocada' });
    const texto = resolverTirada(c, c.estado.tiradasPendientes[0]);
    expect(texto).toContain('vs CA 15 → impacta');
    expect(c.estado.monstruos[0].pv).toBe(0);
    expect(c.estado.monstruos[0].condiciones).toContain('muerto');
  });

  it('un 1 natural siempre falla y un 20 natural siempre impacta con dados dobles', () => {
    const c = ctx([10, 10, 10, 10, 1]);
    run(c, 'iniciar_combate', { monstruos: [{ id: 'ogro' }] });
    run(c, 'pedir_tirada', { personaje: 'Breña', tipo: 'ataque', objetivo: 'm1', motivo: 'x' });
    expect(resolverTirada(c, c.estado.tiradasPendientes[0])).toContain('falla');
    const c2 = ctx([10, 10, 10, 10, 20, 3, 4]);
    run(c2, 'iniciar_combate', { monstruos: [{ id: 'ogro' }] });
    run(c2, 'pedir_tirada', { personaje: 'Breña', tipo: 'ataque', objetivo: 'm1', motivo: 'x' });
    const t = resolverTirada(c2, c2.estado.tiradasPendientes[0]);
    expect(t).toContain('¡CRÍTICO!');
    expect(c2.estado.monstruos[0].pv).toBe(59 - (3 + 4 + 3));
  });

  it('no se piden tiradas a ausentes', () => {
    const c = ctx();
    (c.jugadores[1] as { ausente: number }).ausente = 1;
    expect(() => run(c, 'pedir_tirada', { personaje: 'Tobi', tipo: 'salvacion', caracteristica: 'des', cd: 10, motivo: 'x' })).toThrow('ausente');
  });
});

describe('sugerencias', () => {
  it('se separan de la narración', () => {
    const r = separarSugerencias('El goblin huye.\n\nSUGERENCIAS:\n- Perseguirlo\n- Curar a Breña\n- Registrar el cuerpo');
    expect(r).toEqual({ narracion: 'El goblin huye.', sugerencias: ['Perseguirlo', 'Curar a Breña', 'Registrar el cuerpo'] });
    expect(separarSugerencias('Sin bloque').sugerencias).toEqual([]);
  });
});
