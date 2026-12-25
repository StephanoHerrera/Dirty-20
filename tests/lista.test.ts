import { describe, expect, it } from 'vitest';
import pregenerados from '../content/pregenerados.json';
import { EstadoJuego } from '../src/shared/juego';
import { Personaje, calcular, prepararPersonaje } from '../src/shared/personaje';
import { precioEnPo } from '../src/shared/contenido';
import { ejecutar, modoDeTirada, resolverTirada, type Contexto } from '../src/server/dm/herramientas';
import { promptTurno, protagonismo, ritmo } from '../src/server/dm/prompt';
import { momentosDestacados, textoFinSesion } from '../src/server/dm/motor';
import * as repo from '../src/server/game/repo';
import type { Jugador } from '../src/server/game/repo';
import type { EstadoSala, Mensaje } from '../src/shared/types';
import { esperar, levantar } from './ayuda';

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
const prompt = (c: Contexto, entrada: Parameters<typeof promptTurno>[0]['entrada'] = { tipo: 'continuar' }) =>
  promptTurno({ estado: c.estado, personajes: c.personajes, jugadores: c.jugadores, imagenes: [], resumen: '', historial: [], entrada });

/** Partida rápida con dos jugadores conectados (Ana es la anfitriona), ya empezada. */
async function mesa() {
  const srv = await levantar();
  const ana = new srv.Cliente();
  const beto = new srv.Cliente();
  await ana.pedir('/api/acceso', { password: 'secreto' });
  await beto.pedir('/api/acceso', { password: 'secreto' });
  const { datos } = await ana.pedir('/api/campanas', { nombre: 'Mesa', jugador: 'Ana', pin: '1111', rapida: true });
  await beto.pedir(`/api/campanas/${datos.id}/entrar`, { nombre: 'Beto', pin: '2222', invitacion: datos.invitacion });
  const sa = ana.sala(datos.id);
  const sb = beto.sala(datos.id);
  // Se escucha antes de esperar: el estado puede llegar mientras se espera al otro.
  await Promise.all([esperar<EstadoSala>(sa, 'estado'), esperar<EstadoSala>(sb, 'estado')]);
  const id = datos.id as string;
  const emitir = (s: typeof sa, ev: string, d: object = {}) => s.emitWithAck(ev, d) as Promise<{ ok: boolean; error?: string }>;
  const listo = async () => {
    await srv.motor.esperar(id);
    await new Promise((r) => setTimeout(r, 30));
  };
  await emitir(sa, 'anfitrion', { accion: 'iniciar' });
  await listo();
  const jugadores = repo.listarJugadores(srv.db, id);
  const pj = (nombre: string) => repo.listarPersonajes(srv.db, id).find((p) => p.jugadorId === jugadores.find((j) => j.nombre === nombre)!.id)!;
  const textos = () => repo.ultimosMensajes(srv.db, id).map((m) => m.texto);
  return { srv, id, sa, sb, emitir, listo, pj, textos, estado: () => repo.leerEstado(srv.db, id), jugadores };
}

describe('3 · concentración automática', () => {
  it('si le pegan mientras se concentra, el servidor pide la salvación de Constitución y, si falla, se pierde', () => {
    const c = ctx([2]);
    expect(() => run(c, 'concentracion', { personaje: 'Aelith', conjuro: 'guia-falsa' })).toThrow('no conoce');
    expect(() => run(c, 'concentracion', { personaje: 'Aelith', conjuro: 'proyectil-magico' })).toThrow('no es de concentración');
    run(c, 'concentracion', { personaje: 'Aelith', conjuro: 'detectar-magia' });
    expect(c.personajes[2].personaje.estado!.concentracion).toBe('detectar-magia');
    run(c, 'aplicar_dano', { objetivo: 'Aelith', cantidad: 4 });
    const t = c.estado.tiradasPendientes[0];
    expect(t).toMatchObject({ tipo: 'salvacion', caracteristica: 'con', cd: 10, concentracion: true });
    expect(c.mensajes.at(-1)).toMatch(/^🧠 .*Detectar magia.*CD 10/);
    expect(c.mensajes.at(-2)).toMatch(/^💥/); // primero el golpe, luego el aviso
    const texto = resolverTirada(c, t);
    expect(texto).toContain('Pierde la concentración');
    expect(texto).not.toContain('cúmplelo');
    expect(c.personajes[2].personaje.estado!.concentracion).toBeUndefined();
  });

  it('caer a 0 PG rompe la concentración sin tirar', () => {
    const c = ctx();
    run(c, 'concentracion', { personaje: 'Aelith', conjuro: 'detectar-magia' });
    run(c, 'aplicar_dano', { objetivo: 'Aelith', cantidad: 99 });
    expect(c.personajes[2].personaje.estado!.concentracion).toBeUndefined();
    expect(c.estado.tiradasPendientes).toHaveLength(0);
  });
});

describe('4 · turnos de monstruos sin IA', () => {
  it('siguiente_turno resuelve solo los ataques de los monstruos hasta que le toca a un personaje', () => {
    // Iniciativas: goblin 20, Breña 1, Tobi 1, Aelith 1 → el goblin va primero.
    const c = ctx([20, 1, 1, 1]);
    run(c, 'iniciar_combate', { monstruos: [{ id: 'goblin' }] });
    c.estado.combate!.turno = c.estado.combate!.orden.length - 1; // le toca al último: lo siguiente es el goblin
    const r = run(c, 'siguiente_turno', {});
    expect(r).toMatch(/^Turnos de monstruos \(ya resueltos/);
    expect(r).toContain('Goblin —');
    expect(r).toMatch(/Turno de .*personaje: espera su acción/);
    expect(c.mensajes.some((m) => m.startsWith('Goblin —'))).toBe(true);
  });

  it('en letal atacan al más débil; los «manual» los resuelve el DM', () => {
    const c = ctx([20, 1, 1, 1]);
    c.estado.sesionCero.dificultad = 'letal';
    run(c, 'iniciar_combate', { monstruos: [{ id: 'goblin' }] });
    c.personajes[2].personaje.estado!.pv = 1; // Aelith, la más débil
    c.estado.combate!.turno = c.estado.combate!.orden.length - 1;
    expect(run(c, 'siguiente_turno', {})).toContain('contra Aelith');

    const d = ctx([20, 1, 1, 1]);
    run(d, 'iniciar_combate', { monstruos: [{ id: 'goblin', manual: true }] });
    d.estado.combate!.turno = d.estado.combate!.orden.length - 1;
    expect(run(d, 'siguiente_turno', {})).toContain('monstruo: resuélvelo tú');
  });

  it('un monstruo paralizado pierde su turno', () => {
    const c = ctx([20, 1, 1, 1]);
    run(c, 'iniciar_combate', { monstruos: [{ id: 'goblin' }] });
    run(c, 'poner_condicion', { objetivo: 'm1', condicion: 'paralizado' });
    c.estado.combate!.turno = c.estado.combate!.orden.length - 1;
    expect(run(c, 'siguiente_turno', {})).toContain('no puede actuar (paralizado)');
  });
});

describe('5 · percepción pasiva', () => {
  it('compara la Percepción pasiva con la CD sin pedir tiradas y no revela qué hay', () => {
    const c = ctx();
    const valores = c.personajes.map((p) => calcular(p.personaje).percepcionPasiva);
    const cd = Math.max(...valores);
    const r = run(c, 'percepcion_pasiva', { cd, que: 'una trampa de alambre' });
    expect(r).toContain('Lo notan:');
    expect(c.mensajes.at(-1)).toMatch(/^👁️ .* nota/);
    expect(c.mensajes.at(-1)).not.toContain('alambre');
    expect(c.estado.tiradasPendientes).toHaveLength(0);
    run(c, 'percepcion_pasiva', { cd: 30, que: 'nada' });
    expect(c.mensajes.at(-1)).toContain('Nadie nota nada');
  });
});

describe('6 · reparto del botín', () => {
  it('el oro se reparte solo, incluso lo que sobra', () => {
    const c = ctx();
    const antes = c.personajes.map((p) => p.personaje.oro);
    run(c, 'dar_oro', { cantidad: 10 });
    expect(c.personajes.map((p, i) => p.personaje.oro - antes[i])).toEqual([4, 3, 3]);
    expect(c.mensajes.at(-1)).toContain('sobraron 1');
  });

  it('los objetos van a un botín común y cada quien toma lo suyo con un toque', async () => {
    const m = await mesa();
    try {
      const ctxSrv = (m.srv.motor as unknown as { contexto: (id: string) => Contexto }).contexto(m.id);
      run(ctxSrv, 'dejar_botin', { objetos: [{ nombre: 'Poción de curación', cantidad: 2 }, { nombre: 'Llave oxidada' }] });
      repo.guardarEstado(m.srv.db, m.id, ctxSrv.estado);
      expect(await m.emitir(m.sb, 'tomar_botin', { indice: 0 })).toEqual({ ok: true });
      await m.listo();
      expect(m.estado().botin).toEqual([
        { nombre: 'Poción de curación', cantidad: 1 },
        { nombre: 'Llave oxidada', cantidad: 1 },
      ]);
      expect(m.pj('Beto').personaje.equipo.some((o) => o.id === 'pocion-de-curacion')).toBe(true);
      expect(await m.emitir(m.sa, 'tomar_botin', { indice: 1, todo: true })).toEqual({ ok: true });
      expect((await m.emitir(m.sa, 'tomar_botin', { indice: 5 })).error).toContain('ya no está');
      expect(m.textos().some((t) => t.includes('toma Llave oxidada del botín'))).toBe(true);
    } finally {
      await m.srv.cerrar();
    }
  });
});

describe('8 · ayudar', () => {
  it('ayudar da ventaja a la tirada de otro y cuenta como la acción de quien ayuda', async () => {
    const m = await mesa();
    try {
      const ctxSrv = (m.srv.motor as unknown as { contexto: (id: string) => Contexto }).contexto(m.id);
      run(ctxSrv, 'pedir_tirada', { personaje: m.pj('Beto').id, tipo: 'prueba', caracteristica: 'fue', cd: 12, motivo: 'empujar la roca', riesgo: 'se lastima' });
      repo.guardarEstado(m.srv.db, m.id, ctxSrv.estado);
      const t = m.estado().tiradasPendientes[0];
      expect((await m.emitir(m.sb, 'ayudar', { id: t.id })).error).toContain('ti mismo');
      expect(await m.emitir(m.sa, 'ayudar', { id: t.id })).toEqual({ ok: true });
      const e = m.estado();
      expect(e.tiradasPendientes[0].ayuda).toBe(m.pj('Ana').personaje.nombre);
      expect(e.acciones.map((a) => a.jugador)).toEqual(['Ana']);
      const c2 = (m.srv.motor as unknown as { contexto: (id: string) => Contexto }).contexto(m.id);
      expect(modoDeTirada(c2, e.tiradasPendientes[0]).modo).toBe('ventaja');
      expect((await m.emitir(m.sa, 'ayudar', { id: t.id })).error).toMatch(/Ya le ayuda/);
    } finally {
      await m.srv.cerrar();
    }
  });
});

describe('10 · giro del destino', () => {
  it('una vez por sesión agrega un detalle al mundo; no cuenta como acción y llega al DM como <giro>', async () => {
    const m = await mesa();
    try {
      expect(await m.emitir(m.sb, 'giro', { texto: '¡El tabernero es mi primo!' })).toEqual({ ok: true });
      expect((await m.emitir(m.sb, 'giro', { texto: 'Otro más' })).error).toContain('Ya usaste');
      const e = m.estado();
      expect(e.acciones).toMatchObject([{ giro: true, texto: '¡El tabernero es mi primo!' }]);
      expect(m.srv.motor.listo(m.id, e)).toBe(false); // nadie ha actuado todavía
      await m.emitir(m.sa, 'accion', { texto: 'Pido una cerveza' });
      await m.emitir(m.sb, 'accion', { texto: 'Abrazo a mi primo' });
      await m.listo();
      const ultimo = m.srv.proveedor.peticiones.at(-1)!.mensajes[1].content as string;
      expect(ultimo).toMatch(/<giro personaje=".*" jugador="Beto">¡El tabernero es mi primo!<\/giro>/);
    } finally {
      await m.srv.cerrar();
    }
  });
});

describe('11 · ya lo tenía preparado', () => {
  it('compra algo del catálogo «antes de salir», cobra el precio y solo una vez por sesión', async () => {
    expect(precioEnPo('5 pp')).toEqual({ po: 1, cantidad: 1 });
    expect(precioEnPo('1 po (20)')).toEqual({ po: 1, cantidad: 20 });
    expect(precioEnPo('—')).toBeNull();
    const m = await mesa();
    try {
      const oro = m.pj('Beto').personaje.oro;
      expect((await m.emitir(m.sb, 'preparado', { objeto: 'cota-de-malla' })).error).toContain('tienda');
      expect(await m.emitir(m.sb, 'preparado', { objeto: 'cuerda' })).toEqual({ ok: true });
      await m.listo();
      expect(m.pj('Beto').personaje.oro).toBe(oro - 1);
      expect(m.pj('Beto').personaje.equipo.some((o) => o.id === 'cuerda')).toBe(true);
      expect(m.textos().at(-1)).toContain('ya lo tenía preparado');
      expect((await m.emitir(m.sb, 'preparado', { objeto: 'antorcha' })).error).toContain('Ya usaste');
    } finally {
      await m.srv.cerrar();
    }
  });
});

describe('12 y 13 · protagonismo y ritmo', () => {
  it('el servidor le señala al DM quién lleva rato sin actuar', () => {
    const c = ctx();
    c.estado.turnos = 6;
    c.estado.ultimaAccion = { j0: 6, j1: 5, j2: 1 };
    expect(protagonismo(c.estado, c.personajes, c.jugadores)).toMatch(/^PROTAGONISMO: Aelith .*de Caro.* 5 turnos/);
    c.estado.ultimaAccion.j2 = 5;
    expect(protagonismo(c.estado, c.personajes, c.jugadores)).toBe('');
  });

  it('si el grupo va muy herido, sugiere bajar la presión; si arrasa, meter un giro', () => {
    const c = ctx();
    expect(ritmo(c.estado, c.personajes, c.jugadores)).toBe('');
    for (const p of c.personajes) p.personaje.estado!.pv = 1;
    expect(ritmo(c.estado, c.personajes, c.jugadores)).toContain('Baja la presión');
    const d = ctx([1, 1, 1, 1]);
    run(d, 'iniciar_combate', { monstruos: [{ id: 'goblin' }] });
    d.estado.monstruos[0].pv = 1;
    expect(ritmo(d.estado, d.personajes, d.jugadores)).toContain('arrasando');
    expect(prompt(d)).toContain('RITMO: el grupo va arrasando');
  });
});

describe('14 · memoria de lo decidido', () => {
  it('guarda reglas y cómo trataron a los PNJ, y se las recuerda al DM en cada turno', () => {
    const c = ctx();
    run(c, 'recordar', { tipo: 'regla', texto: 'Trepar el molino: Atletismo CD 12' });
    run(c, 'recordar', { tipo: 'pnj', nombre: 'Doña Pera', texto: 'Desconfía del grupo' });
    run(c, 'recordar', { tipo: 'pnj', nombre: 'doña pera', texto: 'Ahora les debe un favor' });
    expect(() => run(c, 'recordar', { tipo: 'pnj', texto: 'sin nombre' })).toThrow('nombre');
    expect(c.estado.memoria).toHaveLength(2);
    expect(c.mensajes.at(-1)).toContain('📏 Regla de la mesa');
    const p = prompt(c);
    expect(p).toContain('REGLAS YA DECIDIDAS (aplícalas igual): Trepar el molino: Atletismo CD 12');
    expect(p).toContain('Doña Pera: Ahora les debe un favor');
  });
});

describe('15 · reloj de amenaza', () => {
  it('se crea, avanza y avisa cuando se llena', () => {
    const c = ctx();
    run(c, 'reloj', { accion: 'crear', nombre: 'El molino despierta', total: 3 });
    expect(() => run(c, 'reloj', { accion: 'crear', nombre: 'el molino despierta' })).toThrow('Ya existe');
    run(c, 'reloj', { accion: 'avanzar', nombre: 'El molino despierta', pasos: 2 });
    expect(run(c, 'reloj', { accion: 'avanzar', nombre: 'El molino despierta' })).toContain('se llenó');
    expect(c.mensajes.at(-1)).toBe('⏰ ¡El molino despierta! El reloj se llenó.');
    expect(prompt(c)).toContain('El molino despierta 3/3 (¡LLENO!');
  });

  it('un reloj «solo» sube un paso con cada turno del DM fuera de combate', async () => {
    const m = await mesa();
    try {
      const e = m.estado();
      e.relojes = [{ nombre: 'Llegan los guardias', actual: 0, total: 4, solo: true }];
      repo.guardarEstado(m.srv.db, m.id, e);
      await m.emitir(m.sa, 'accion', { texto: 'Miro alrededor' });
      await m.emitir(m.sb, 'accion', { texto: 'Bostezo' });
      await m.listo();
      expect(m.estado().relojes[0].actual).toBe(1);
    } finally {
      await m.srv.cerrar();
    }
  });
});

describe('17 · saltar esto, anónimo', () => {
  it('el DM cambia la escena sin saber quién lo pidió, y el tema queda como prohibido', async () => {
    const m = await mesa();
    try {
      const antes = m.srv.proveedor.peticiones.length;
      expect(await m.emitir(m.sb, 'saltar', { tema: 'Payasos' })).toEqual({ ok: true });
      await m.listo();
      const aviso = m.textos().find((t) => t.startsWith('🚫'))!;
      expect(aviso).toContain('Alguien pidió saltar esto');
      expect(aviso).not.toContain('Beto');
      const peticion = m.srv.proveedor.peticiones[antes].mensajes[1].content as string;
      expect(peticion).toContain('🚫 SALTAR ESTO');
      expect(peticion).not.toMatch(/Beto pidió/);
      expect(m.estado().saltar).toBe(false);
      expect(m.estado().sesionCero.evitar).toContain('Payasos');
    } finally {
      await m.srv.cerrar();
    }
  });
});

describe('18 · resumen de fin de sesión', () => {
  it('los momentos destacados los cuenta el servidor', () => {
    const t = (autor: string, total: number, n20 = false, n1 = false): Mensaje =>
      ({ id: 1, tipo: 'tirada', autor, autorId: 'j', texto: '', creado: '', tirada: { pedidaPorDm: true, total, natural20: n20, natural1: n1, etiqueta: 'Atletismo' } }) as Mensaje;
    const d = momentosDestacados([t('Ana', 15), t('Beto', 21, true), t('Caro', 2, false, true), { id: 2, tipo: 'sistema', autor: 'DM', autorId: null, texto: 'Goblin recibe 7 de daño: PV 0/7. ¡Queda fuera de combate!', creado: '' }]);
    expect(d[0]).toBe('🎲 Mejor tirada: Beto sacó ¡20 natural! en Atletismo');
    expect(d).toContain('💀 1 uno natural (Caro)');
    expect(d).toContain('⚔️ 1 enemigo derrotado');
    expect(textoFinSesion({ numero: 1, campana: 'Mesa', historia: 'Pasó algo.', xp: [{ nombre: 'Ana', xp: 50 }], destacados: d })).toContain('⭐ Experiencia: Ana +50 PX');
  });

  it('el anfitrión termina la sesión: sale la tarjeta y se renuevan el giro y «ya lo tenía preparado»', async () => {
    const m = await mesa();
    try {
      await m.emitir(m.sb, 'giro', { texto: 'Llueve ranas' });
      expect((await m.emitir(m.sb, 'anfitrion', { accion: 'terminar_sesion' })).error).toContain('anfitrión');
      const tarjeta = esperar<Mensaje>(m.sb, 'mensaje', (x) => !!x.resumenSesion);
      expect(await m.emitir(m.sa, 'anfitrion', { accion: 'terminar_sesion' })).toEqual({ ok: true });
      const msg = await tarjeta;
      expect(msg.resumenSesion).toMatchObject({ numero: 1, campana: 'Mesa', historia: 'El grupo exploró, discutió mucho y sobrevivió de milagro.' });
      expect(msg.texto).toMatch(/^📜 Mesa — Sesión 1/);
      expect(msg.resumenSesion!.destacados.some((x) => x.includes('Llueve ranas'))).toBe(true);
      await m.listo();
      expect(m.estado().sesion).toMatchObject({ numero: 2, giros: [], preparados: [] });
      expect(await m.emitir(m.sb, 'giro', { texto: 'Ahora llueven sapos' })).toEqual({ ok: true });
    } finally {
      await m.srv.cerrar();
    }
  });
});
