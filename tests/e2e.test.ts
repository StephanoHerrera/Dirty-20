import { afterAll, describe, expect, it } from 'vitest';
import type { Socket } from 'socket.io-client';
import * as repo from '../src/server/game/repo';
import { calcular } from '../src/shared/personaje';
import type { EstadoSala, JuegoPublico, Mensaje } from '../src/shared/types';
import { esperar, levantar } from './ayuda';

/**
 * Extremo a extremo: 3 jugadores, cada uno con su navegador (cliente Socket.IO con sus cookies),
 * juegan una partida rápida con el DM simulado. Se verifica que todos vean lo mismo y que
 * nada de lo que narra la IA contradiga el estado del servidor.
 */
describe('partida completa con 3 jugadores', async () => {
  const srv = await levantar();
  afterAll(() => srv.cerrar());
  const nombres = ['Ana', 'Beto', 'Caro'];
  const clientes = nombres.map(() => new srv.Cliente());
  let id = '';
  const sockets: Socket[] = [];
  /** Lo que cada navegador ha recibido. */
  const vistos: { mensajes: Mensaje[]; juego?: JuegoPublico['juego'] }[] = nombres.map(() => ({ mensajes: [] }));

  const conectar = async (i: number) => {
    const s = clientes[i].sala(id);
    const e = await esperar<EstadoSala>(s, 'estado');
    vistos[i] = { mensajes: [...e.mensajes], juego: e.juego };
    s.on('mensaje', (m: Mensaje) => vistos[i].mensajes.push(m));
    s.on('juego', (j: JuegoPublico) => (vistos[i].juego = j.juego));
    s.on('estado', (e2: EstadoSala) => (vistos[i] = { mensajes: [...e2.mensajes], juego: e2.juego }));
    sockets[i] = s;
    return e;
  };
  const emitir = (i: number, ev: string, d: object = {}) => sockets[i].emitWithAck(ev, d) as Promise<{ ok: boolean; error?: string }>;
  const listo = async () => {
    await srv.motor.esperar(id);
    await new Promise((r) => setTimeout(r, 50)); // que lleguen los eventos
  };
  const estado = () => repo.leerEstado(srv.db, id);
  const pjDe = (i: number) => repo.listarPersonajes(srv.db, id).find((p) => p.jugadorId === repo.listarJugadores(srv.db, id)[i].id)!;

  it('se crea la partida rápida y entran los 3', async () => {
    for (const c of clientes) await c.pedir('/api/acceso', { password: 'secreto' });
    const r = await clientes[0].pedir('/api/campanas', { nombre: 'Partida rápida', jugador: 'Ana', pin: '1111', rapida: true });
    id = r.datos.id;
    for (const i of [1, 2]) await clientes[i].pedir(`/api/campanas/${id}/entrar`, { nombre: nombres[i], pin: '2222', invitacion: r.datos.invitacion });
    for (const i of [0, 1, 2]) await conectar(i);
    expect(repo.listarPersonajes(srv.db, id)).toHaveLength(3);
  });

  it('el DM abre la aventura y los 3 ven la misma narración', async () => {
    await emitir(0, 'anfitrion', { accion: 'iniciar' });
    await listo();
    const ultimos = vistos.map((v) => v.mensajes.filter((m) => m.tipo === 'narracion').at(-1)?.texto);
    expect(ultimos[0]).toBeTruthy();
    expect(new Set(ultimos).size).toBe(1);
    expect(vistos.every((v) => v.juego?.sugerencias.length === 3)).toBe(true);
  });

  it('exploración: el DM pide una tirada, el jugador tira y se narra el resultado real', async () => {
    await emitir(0, 'accion', { texto: 'Busco pistas en el suelo' });
    await emitir(1, 'accion', { texto: 'Vigilo el camino' });
    await emitir(2, 'accion', { texto: 'Me quedo atrás' });
    await listo();
    const t = estado().tiradasPendientes[0];
    expect(t).toMatchObject({ jugadorId: repo.listarJugadores(srv.db, id)[0].id, etiqueta: 'Tira Investigación', cd: 12 });
    expect(vistos[1].juego?.tiradasPendientes[0].id).toBe(t.id);
    await emitir(0, 'tirar_pendiente', { id: t.id });
    await listo();
    const tirada = vistos[2].mensajes.filter((m) => m.tipo === 'tirada').at(-1)!;
    expect(tirada.tirada).toMatchObject({ pedidaPorDm: true, cd: 12 });
    expect(tirada.tirada!.exito).toBe(tirada.tirada!.total >= 12);
    expect(estado().tiradasPendientes).toEqual([]);
  });

  it('combate: iniciativa, ataque del jugador y daño coherente con el estado', async () => {
    for (const i of [0, 1, 2]) await emitir(i, 'accion', { texto: 'Ataco a lo que se mueva' });
    await listo();
    let e = estado();
    expect(e.combate?.orden).toHaveLength(5);
    expect(e.monstruos.map((m) => m.monstruoId)).toEqual(['goblin', 'goblin']);

    // Atacan por turnos hasta que alguien recibe una tirada de ataque.
    for (let intento = 0; intento < 6 && !estado().tiradasPendientes.length; intento++) {
      e = estado();
      const actual = e.combate!.orden[e.combate!.turno];
      const i = actual.tipo === 'pj' ? [0, 1, 2].find((k) => pjDe(k).id === actual.id)! : 0;
      await emitir(i, 'accion', { texto: 'Ataco al goblin' });
      if (actual.tipo !== 'pj') await emitir(i, 'forzar').catch(() => {});
      await listo();
    }
    const t = estado().tiradasPendientes[0];
    expect(t?.tipo).toBe('ataque');
    const objetivo = estado().monstruos.find((m) => m.id === t.objetivo)!;
    const i = [0, 1, 2].find((k) => pjDe(k).jugadorId === t.jugadorId)!;
    await emitir(i, 'tirar_pendiente', { id: t.id });
    await listo();
    const msg = vistos[0].mensajes.filter((m) => m.tipo === 'tirada').at(-1)!;
    const despues = estado().monstruos.find((m) => m.id === objetivo.id)!;
    const dano = msg.texto.match(/recibe (\d+) de daño/);
    expect(despues.pv).toBe(dano ? Math.max(0, objetivo.pv - Number(dano[1])) : objetivo.pv);
    expect(msg.tirada!.exito).toBe(!!dano || msg.texto.includes('sin daño'));
  });

  it('la vida que muestran los navegadores es la del servidor', async () => {
    const enServidor = repo.listarPersonajes(srv.db, id).map((p) => p.personaje.estado!.pv);
    expect(enServidor.every((pv, k) => pv <= calcular(repo.listarPersonajes(srv.db, id)[k].personaje).pvMax)).toBe(true);
    expect(vistos[1].juego).toEqual(estado());
  });

  it('un jugador recarga la página y vuelve justo donde iba', async () => {
    const antes = vistos[1];
    sockets[1].disconnect();
    const e = await conectar(1);
    expect(e.juego).toEqual(estado());
    expect(e.mensajes.map((m) => m.id)).toEqual(antes.mensajes.slice(-e.mensajes.length).map((m) => m.id));
    expect(e.personajes.map((p) => p.personaje.estado)).toEqual(repo.listarPersonajes(srv.db, id).map((p) => p.personaje.estado));
  });
});
