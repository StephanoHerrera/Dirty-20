import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { EstadoSala, Mensaje } from '../src/shared/types';
import { esperar, levantar } from './ayuda';

let srv: Awaited<ReturnType<typeof levantar>>;
let Cliente: typeof srv.Cliente;

beforeAll(async () => {
  srv = await levantar(() => 20);
  Cliente = srv.Cliente;
});
afterAll(async () => {
  await srv.cerrar();
});

describe('acceso y sala en tiempo real', () => {
  let anfitrion: InstanceType<typeof Cliente>;
  let ana: InstanceType<typeof Cliente>;
  let beto: InstanceType<typeof Cliente>;
  beforeAll(() => {
    anfitrion = new Cliente();
    ana = new Cliente();
    beto = new Cliente();
  });
  let campanaId = '';
  let invitacion = '';

  it('exige la contraseña del sitio', async () => {
    expect((await anfitrion.pedir('/api/campanas', { nombre: 'X', jugador: 'Y', pin: '1234' })).status).toBe(401);
    expect((await anfitrion.pedir('/api/acceso', { password: 'mal' })).status).toBe(401);
    expect((await anfitrion.pedir('/api/acceso', { password: 'secreto' })).status).toBe(200);
    expect((await anfitrion.pedir('/api/sesion')).datos).toMatchObject({ acceso: true });
  });

  it('el anfitrión crea la campaña y obtiene invitación', async () => {
    const r = await anfitrion.pedir('/api/campanas', { nombre: 'La cripta', jugador: 'Héctor', pin: '1111' });
    expect(r.status).toBe(200);
    campanaId = r.datos.id;
    invitacion = r.datos.invitacion;
    expect(invitacion).toMatch(/^[\w-]{16}$/);
  });

  it('valida los datos con mensajes en español', async () => {
    const r = await anfitrion.pedir('/api/campanas', { nombre: 'X', jugador: 'Y', pin: '12' });
    expect(r.status).toBe(400);
    expect(r.datos.error).toBe('El PIN debe tener de 4 a 8 números');
  });

  it('un jugador nuevo necesita la invitación', async () => {
    await ana.pedir('/api/acceso', { password: 'secreto' });
    await beto.pedir('/api/acceso', { password: 'secreto' });
    expect((await ana.pedir(`/api/campanas/${campanaId}/entrar`, { nombre: 'Ana', pin: '2222' })).status).toBe(403);
    expect((await ana.pedir(`/api/campanas/${campanaId}/entrar`, { nombre: 'Ana', pin: '2222', invitacion })).datos.nuevo).toBe(true);
    expect((await beto.pedir(`/api/campanas/${campanaId}/entrar`, { nombre: 'Beto', pin: '3333', invitacion })).datos.nuevo).toBe(true);
  });

  it('los 3 ven el mismo chat y los mismos dados', async () => {
    const sockets = [anfitrion, ana, beto].map((c) => c.sala(campanaId));
    const estados = await Promise.all(sockets.map((s) => esperar<EstadoSala>(s, 'estado')));
    expect(estados[0].jugadores.map((j) => j.nombre)).toEqual(['Héctor', 'Ana', 'Beto']);
    expect(estados[0].campana.invitacion).toBe(invitacion);
    expect(estados[1].campana.invitacion).toBeUndefined();

    const chats = sockets.map((s) => esperar<Mensaje>(s, 'mensaje', (m) => m.tipo === 'jugador'));
    expect(await sockets[1].emitWithAck('chat', { texto: '¡Hola, mesa!' })).toEqual({ ok: true });
    for (const m of await Promise.all(chats)) expect(m).toMatchObject({ autor: 'Ana', texto: '¡Hola, mesa!' });

    const tiradas = sockets.map((s) => esperar<Mensaje>(s, 'mensaje', (m) => m.tipo === 'tirada'));
    await sockets[2].emitWithAck('tirar', { cantidad: 1, caras: 20, modificador: 2, modo: 'ventaja' });
    for (const m of await Promise.all(tiradas)) {
      expect(m.autor).toBe('Beto');
      expect(m.tirada).toMatchObject({ total: 22, natural20: true, pedidaPorDm: false });
    }

    expect(await sockets[0].emitWithAck('tirar', { cantidad: 1, caras: 7 })).toMatchObject({ ok: false });
  });

  it('al recargar, el jugador recupera todo', async () => {
    const s = ana.sala(campanaId);
    const e = await esperar<EstadoSala>(s, 'estado');
    expect(e.mensajes.map((m) => m.texto)).toContain('¡Hola, mesa!');
    expect(e.mensajes.some((m) => m.tipo === 'tirada')).toBe(true);
  });

  it('entrar desde otro dispositivo con nombre y PIN, con límite de intentos', async () => {
    const otro = new Cliente();
    await otro.pedir('/api/acceso', { password: 'secreto' });
    expect((await otro.pedir(`/api/campanas/${campanaId}/entrar`, { nombre: 'ana', pin: '2222' })).status).toBe(200);

    const atacante = new Cliente();
    await atacante.pedir('/api/acceso', { password: 'secreto' });
    for (let i = 0; i < 5; i++) {
      expect((await atacante.pedir(`/api/campanas/${campanaId}/entrar`, { nombre: 'Beto', pin: '0000' })).status).toBe(401);
    }
    expect((await atacante.pedir(`/api/campanas/${campanaId}/entrar`, { nombre: 'Beto', pin: '3333' })).status).toBe(429);
  });

  it('sin cookie de jugador no entra a la sala', async () => {
    const intruso = new Cliente();
    await intruso.pedir('/api/acceso', { password: 'secreto' });
    const s = intruso.sala(campanaId);
    expect(await esperar<string>(s, 'error_sala')).toBe('Sesión no válida');
  });
});
