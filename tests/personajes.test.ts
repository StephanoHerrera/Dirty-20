import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import pregenerados from '../content/pregenerados.json';
import { Personaje, calcular, validarPersonaje } from '../src/shared/personaje';
import { personajeSorpresa } from '../src/client/generadores';
import type { PersonajeEnMesa, EstadoSala } from '../src/shared/types';
import { esperar, levantar } from './ayuda';

describe('Sorpréndeme', () => {
  it('siempre genera personajes válidos', () => {
    for (let i = 0; i < 300; i++) {
      const p = personajeSorpresa();
      expect([`${p.raza}/${p.clase}/${p.trasfondo}`, validarPersonaje(p)]).toEqual([`${p.raza}/${p.clase}/${p.trasfondo}`, []]);
    }
  });
});

describe('personajes en el servidor', () => {
  let srv: Awaited<ReturnType<typeof levantar>>;
  let campanaId = '';
  let ana: InstanceType<typeof srv.Cliente>;
  let beto: InstanceType<typeof srv.Cliente>;

  beforeAll(async () => {
    srv = await levantar();
    ana = new srv.Cliente();
    beto = new srv.Cliente();
    await ana.pedir('/api/acceso', { password: 'secreto' });
    await beto.pedir('/api/acceso', { password: 'secreto' });
    const c = await ana.pedir('/api/campanas', { nombre: 'Prueba', jugador: 'Ana', pin: '1111' });
    campanaId = c.datos.id;
    await beto.pedir(`/api/campanas/${campanaId}/entrar`, { nombre: 'Beto', pin: '2222', invitacion: c.datos.invitacion });
  });
  afterAll(async () => {
    await srv.cerrar();
  });

  it('sin personaje devuelve null y exige estar en la campaña', async () => {
    expect((await ana.pedir(`/api/campanas/${campanaId}/personaje`)).datos).toEqual({ personaje: null });
    const extrano = new srv.Cliente();
    await extrano.pedir('/api/acceso', { password: 'secreto' });
    expect((await extrano.pedir(`/api/campanas/${campanaId}/personaje`)).status).toBe(401);
  });

  it('guarda un personaje creado, con vida llena, y avisa a la mesa', async () => {
    const s = beto.sala(campanaId);
    await esperar<EstadoSala>(s, 'estado');
    const aviso = esperar<PersonajeEnMesa[]>(s, 'personajes');
    const p = personajeSorpresa();
    const r = await ana.pedir(`/api/campanas/${campanaId}/personaje`, { personaje: p }, 'PUT');
    expect(r.status).toBe(200);
    const lista = await aviso;
    expect(lista[0].personaje.nombre).toBe(p.nombre);
    expect(lista[0].personaje.estado?.pv).toBe(calcular(p).pvMax);
  });

  it('al editar conserva el estado (vida actual)', async () => {
    const actual = (await ana.pedir(`/api/campanas/${campanaId}/personaje`)).datos.personaje as Personaje;
    srv.db.prepare("UPDATE characters SET datos_json = json_set(datos_json, '$.estado.pv', 1)").run();
    const r = await ana.pedir(`/api/campanas/${campanaId}/personaje`, { personaje: { ...actual, estado: undefined, nombre: 'Renombrado' } }, 'PUT');
    expect(r.datos.personaje).toMatchObject({ nombre: 'Renombrado', estado: { pv: 1 } });
  });

  it('rechaza personajes que rompen las reglas', async () => {
    const p = Personaje.parse(pregenerados[0].personaje);
    const r = await beto.pedir(`/api/campanas/${campanaId}/personaje`, { personaje: { ...p, base: { ...p.base, fue: 18 } } }, 'PUT');
    expect(r.status).toBe(400);
    expect(r.datos.error).toMatch(/valores estándar/);
    expect((await beto.pedir(`/api/campanas/${campanaId}/personaje`, { personaje: { nombre: 'x' } }, 'PUT')).status).toBe(400);
  });

  it('elige un pregenerado', async () => {
    const r = await beto.pedir(`/api/campanas/${campanaId}/personaje/pregenerado`, { id: 'dorna' });
    expect(r.datos.personaje.nombre).toBe('Dorna Piedrafiel');
    expect(r.datos.personaje.estado.pv).toBe(calcular(r.datos.personaje).pvMax);
    expect((await beto.pedir(`/api/campanas/${campanaId}/personaje/pregenerado`, { id: 'nadie' })).status).toBe(404);
  });

  it('tira 4d6 descartando el menor', async () => {
    const r = await ana.pedir('/api/tirar-caracteristicas', {});
    expect(r.datos.tiradas).toHaveLength(6);
    for (const t of r.datos.tiradas) {
      expect(t.dados).toHaveLength(4);
      expect(t.total).toBe(t.dados.reduce((a: number, b: number) => a + b, 0) - Math.min(...t.dados));
      expect(t.total).toBeGreaterThanOrEqual(3);
      expect(t.total).toBeLessThanOrEqual(18);
    }
  });
});

describe('estado del personaje', () => {
  it('el navegador no puede cambiar la vida al guardar', async () => {
    const srv = await levantar();
    const c = new srv.Cliente();
    await c.pedir('/api/acceso', { password: 'secreto' });
    const { datos } = await c.pedir('/api/campanas', { nombre: 'X', jugador: 'Yo', pin: '1234' });
    const p = personajeSorpresa();
    const r = await c.pedir(`/api/campanas/${datos.id}/personaje`, { personaje: { ...p, estado: { pv: 999 } } }, 'PUT');
    expect(r.datos.personaje.estado.pv).toBe(calcular(p).pvMax);
    await srv.cerrar();
  });
});
