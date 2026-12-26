import { describe, expect, it } from 'vitest';
import pregenerados from '../content/pregenerados.json';
import { EstadoJuego } from '../src/shared/juego';
import { Personaje, prepararPersonaje } from '../src/shared/personaje';
import { combinarModo, influencias } from '../src/shared/condiciones';
import { ejecutar, pasarRondas, resolverTirada, type Contexto } from '../src/server/dm/herramientas';
import { promptTurno } from '../src/server/dm/prompt';
import type { Jugador } from '../src/server/game/repo';
import { esperar, levantar } from './ayuda';
import type { EstadoSala } from '../src/shared/types';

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
const conds = (c: Contexto, i: number) => c.personajes[i].personaje.estado!.condiciones;

describe('7 · riesgo anunciado', () => {
  it('pruebas y salvaciones exigen decir qué pasa si fallan, y el resultado se lo recuerda al DM', () => {
    const c = ctx([3]);
    expect(() => run(c, 'pedir_tirada', { personaje: 'Tobi', tipo: 'prueba', habilidad: 'atletismo', cd: 15, motivo: 'saltar' })).toThrow('riesgo');
    run(c, 'pedir_tirada', { personaje: 'Tobi', tipo: 'prueba', habilidad: 'atletismo', cd: 15, motivo: 'saltar', riesgo: 'cae al río' });
    expect(c.mensajes.at(-1)).toContain('⚠️ Si falla: cae al río');
    const texto = resolverTirada(c, c.estado.tiradasPendientes[0]);
    expect(texto).toContain('FALLO');
    expect(texto).toContain('Riesgo anunciado, cúmplelo: cae al río');
  });
});

describe('2 · ventaja y desventaja automáticas por condiciones', () => {
  it('reglas: envenenado da desventaja, atacar a alguien derribado o paralizado da ventaja, y se anulan', () => {
    expect(combinarModo('normal', influencias('ataque', ['envenenado']))).toMatchObject({ modo: 'desventaja', razon: 'desventaja: 🤢 envenenado' });
    expect(combinarModo('normal', influencias('ataque', [], ['derribado'])).modo).toBe('ventaja');
    expect(combinarModo('normal', influencias('ataque', ['envenenado'], ['paralizado']))).toMatchObject({ modo: 'normal' });
    expect(combinarModo('ventaja', influencias('prueba', ['asustado'])).modo).toBe('normal');
    expect(influencias('salvacion', ['paralizado'], [], 'des').fallaSola).toContain('paralizado');
    expect(influencias('salvacion', ['paralizado'], [], 'sab').fallaSola).toBeUndefined();
  });

  it('el servidor tira con desventaja si el personaje está envenenado, y lo dice', () => {
    const c = ctx([18, 4]);
    run(c, 'poner_condicion', { objetivo: 'Tobi', condicion: 'envenenado' });
    run(c, 'pedir_tirada', { personaje: 'Tobi', tipo: 'prueba', habilidad: 'sigilo', cd: 10, motivo: 'esconderse', riesgo: 'lo ven' });
    expect(c.mensajes.at(-1)).toContain('con desventaja (desventaja: 🤢 envenenado)');
    const texto = resolverTirada(c, c.estado.tiradasPendientes[0]);
    expect(texto).toContain('desventaja: 🤢 envenenado');
    expect(texto).toMatch(/^Tobías.*: 4 \[descarta 18\]/);
  });

  it('un monstruo que ataca a alguien derribado tira con ventaja', () => {
    const c = ctx([20, 20, 20]);
    run(c, 'iniciar_combate', { monstruos: [{ id: 'goblin', cantidad: 1 }] });
    run(c, 'poner_condicion', { objetivo: 'Breña', condicion: 'derribado' });
    const r = run(c, 'tirar_dm', { tipo: 'ataque', monstruo: 'm1', accion: 'Cimitarra', objetivo: 'Breña' });
    expect(r).toContain('ventaja: objetivo 🤕 derribado');
  });
});

describe('9 · inspiración', () => {
  it('el DM la da, el jugador la gasta para tirar con ventaja y se acaba', () => {
    const c = ctx([5, 17]);
    expect(run(c, 'dar_inspiracion', { personaje: 'Tobi', motivo: 'plan brillante' })).toContain('tiene inspiración');
    expect(c.mensajes.at(-1)).toContain('✨ Tobías');
    expect(() => run(c, 'dar_inspiracion', { personaje: 'Tobi', motivo: 'otra' })).toThrow('ya tiene');
    run(c, 'pedir_tirada', { personaje: 'Tobi', tipo: 'prueba', habilidad: 'sigilo', cd: 15, motivo: 'pasar', riesgo: 'lo ven' });
    const texto = resolverTirada(c, c.estado.tiradasPendientes[0], true);
    expect(texto).toContain('ventaja: ✨ inspiración');
    expect(texto).toContain('ÉXITO');
    expect(c.personajes[1].personaje.estado!.inspirado).toBe(false);
    run(c, 'pedir_tirada', { personaje: 'Tobi', tipo: 'prueba', habilidad: 'sigilo', cd: 15, motivo: 'pasar', riesgo: 'lo ven' });
    expect(() => resolverTirada(c, c.estado.tiradasPendientes[0], true)).toThrow('no tiene inspiración');
  });
});

describe('1 · condiciones que se quitan solas', () => {
  it('por rondas en combate, fuera de combate (10 por turno) y al descansar', () => {
    const c = ctx();
    run(c, 'poner_condicion', { objetivo: 'Tobi', condicion: 'asustado', rondas: 2 });
    expect(c.mensajes.at(-1)).toContain('durante 2 rondas');
    pasarRondas(c, 1);
    expect(conds(c, 1)).toContain('asustado');
    pasarRondas(c, 1);
    expect(conds(c, 1)).not.toContain('asustado');
    expect(c.mensajes.at(-1)).toContain('Ramaseca ya no está asustado');
    run(c, 'poner_condicion', { objetivo: 'Breña', condicion: 'envenenado', hasta: 'descanso_corto' });
    run(c, 'descansar', { tipo: 'corto' });
    expect(conds(c, 0)).not.toContain('envenenado');
    expect(c.estado.duraciones).toEqual([]);
  });

  it('quien está derribado se levanta al empezar su turno', () => {
    const c = ctx([20, 1, 1]);
    run(c, 'iniciar_combate', { monstruos: [{ id: 'goblin', cantidad: 1 }] });
    const orden = c.estado.combate!.orden;
    const brena = orden.findIndex((x) => x.nombre.startsWith('Breña'));
    run(c, 'poner_condicion', { objetivo: 'Breña', condicion: 'derribado' });
    c.estado.combate!.turno = (brena - 1 + orden.length) % orden.length;
    const r = run(c, 'siguiente_turno', {});
    expect(r).toContain('se levantó');
    expect(conds(c, 0)).not.toContain('derribado');
  });
});

describe('16 · sesión cero', () => {
  it('en modo tranquilo nadie muere, y el prompt lleva los acuerdos y temas prohibidos', () => {
    const c = ctx();
    c.estado.sesionCero = { dificultad: 'tranquila', enfoque: ['misterio'], evitar: ['arañas'] };
    run(c, 'aplicar_dano', { objetivo: 'Tobi', cantidad: 50 });
    for (let i = 0; i < 3; i++) run(c, 'aplicar_dano', { objetivo: 'Tobi', cantidad: 1 });
    expect(conds(c, 1)).not.toContain('muerto');
    expect(conds(c, 1)).toContain('estable');
    const p = promptTurno({ estado: c.estado, personajes: c.personajes, jugadores: c.jugadores, imagenes: [], resumen: '', historial: [], entrada: { tipo: 'continuar' } });
    expect(p).toContain('TRANQUILA');
    expect(p).toContain('misterios y pistas');
    expect(p).toContain('TEMAS PROHIBIDOS');
    expect(p).toContain('arañas');
  });

  it('el anfitrión decide la dificultad; cualquiera agrega temas a evitar sin que se sepa quién', async () => {
    const srv = await levantar();
    try {
      const ana = new srv.Cliente();
      await ana.pedir('/api/acceso', { password: 'secreto' });
      const { datos } = await ana.pedir('/api/campanas', { nombre: 'X', jugador: 'Ana', pin: '1111', rapida: true });
      const beto = new srv.Cliente();
      await beto.pedir('/api/acceso', { password: 'secreto' });
      await beto.pedir(`/api/campanas/${datos.id}/entrar`, { nombre: 'Beto', pin: '2222', invitacion: datos.invitacion });
      const sa = ana.sala(datos.id);
      const sb = beto.sala(datos.id);
      await Promise.all([esperar(sa, 'estado'), esperar(sb, 'estado')]);
      expect((await sb.emitWithAck('sesion_cero', { dificultad: 'letal' })).error).toMatch(/anfitrión/);
      const cambio = esperar<{ juego: EstadoSala['juego'] }>(sa, 'juego', (j) => j.juego.sesionCero.evitar.length > 0);
      expect(await sb.emitWithAck('sesion_cero', { agregarEvitar: 'Arañas' })).toEqual({ ok: true });
      expect((await cambio).juego.sesionCero.evitar).toEqual(['Arañas']);
      expect(await sa.emitWithAck('sesion_cero', { dificultad: 'tranquila', enfoque: ['charla'] })).toEqual({ ok: true });
      await srv.motor.esperar(datos.id);
      const s = (await import('../src/server/game/repo')).leerEstado(srv.db, datos.id).sesionCero;
      expect(s).toEqual({ dificultad: 'tranquila', enfoque: ['charla'], evitar: ['Arañas'] });
      const avisos = (await import('../src/server/game/repo')).ultimosMensajes(srv.db, datos.id).map((m) => m.texto);
      expect(avisos.some((t) => t.includes('Alguien agregó un tema a evitar') && !t.includes('Beto'))).toBe(true);
    } finally {
      await srv.cerrar();
    }
  });
});
