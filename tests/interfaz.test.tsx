import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { brotliCompressSync, brotliDecompressSync } from 'node:zlib';
import { get } from 'node:http';
import type { AddressInfo } from 'node:net';
import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import pregenerados from '../content/pregenerados.json';
import { EstadoJuego } from '../src/shared/juego';
import { Personaje, puedeSubir } from '../src/shared/personaje';
import type { EstadoSala, Mensaje } from '../src/shared/types';
import { ambienteDe, horaDe, motivoDe } from '../src/client/ambiente';
import { actoresDe, nombreCorto } from '../src/client/actores';
import { leerAviso } from '../src/client/iconos';
import { agrupar, Chat } from '../src/client/components/Chat';
import { posibilidades } from '../src/client/components/acciones/TiradaPedida';
import { abrirDB } from '../src/server/db';
import { crearApp } from '../src/server/app';
import { config } from './ayuda';

const limpio = (h: string) => h.replace(/<!-- -->/g, '');

describe('la interfaz viaja con el grupo', () => {
  it('del nombre del lugar sale su paisaje, y gana lo más específico', () => {
    const casos: [string, string][] = [
      ['El molino abandonado', 'molino'],
      ['La cripta bajo el molino', 'cueva'],
      ['La aldea de Encinar', 'aldea'],
      ['El bosque de los Susurros', 'bosque'],
      ['La Montaña Partida', 'montana'],
      ['Muelle de Marlúa', 'puerto'],
      ['La posada del Jabalí Tuerto', 'taberna'],
      ['Círculo de menhires', 'ritual'],
      ['El paso nevado', 'nieve'],
      ['Por comenzar', 'campamento'],
      ['Un sitio sin pistas', 'camino'],
    ];
    for (const [lugar, motivo] of casos) expect(motivoDe(lugar), lugar).toBe(motivo);
  });

  it('la hora cambia los colores, y el combate los pone rojos sin importar el lugar', () => {
    expect(horaDe('El molino, de noche')).toBe('noche');
    expect(horaDe('El puerto al atardecer')).toBe('atardecer');
    expect(horaDe('El puerto')).toBe('dia');
    const en = (lugar: string, extra: object = {}) => ambienteDe(EstadoJuego.parse({ escena: { lugar, objetivo: '' }, ...extra }));
    expect(en('El bosque de noche').paleta.h).not.toBe(en('El bosque').paleta.h);
    // Bajo tierra no hay cielo que oscurecer.
    expect(en('La cueva de noche').paleta).toEqual(en('La cueva').paleta);
    const combate = { combate: { ronda: 1, turno: 0, orden: [] } };
    expect(en('El bosque', combate).paleta.h).toBe(en('El puerto', combate).paleta.h);
  });
});

describe('lo que se ve de un vistazo', () => {
  it('nombres cortos: el apodo, el primer nombre o el número del enemigo', () => {
    expect(nombreCorto('Tobías «Tobi» Ramaseca')).toBe('Tobi');
    expect(nombreCorto('Breña Altamira')).toBe('Breña');
    expect(nombreCorto('Goblin 2')).toBe('Goblin 2');
    expect(nombreCorto('Tragón, el ogro')).toBe('Tragón');
  });

  it('los avisos cambian su emoji por un icono con color; los desconocidos se quedan igual', () => {
    expect(leerAviso('💚 Tobi recupera 7 PG.')).toMatchObject({ familia: 'bosque', texto: 'Tobi recupera 7 PG.' });
    expect(leerAviso('⚔️ ¡Combate!')).toMatchObject({ familia: 'rubi', texto: '¡Combate!' });
    expect(leerAviso('⏸️ El anfitrión pausó la partida.')).toMatchObject({ familia: 'cielo', texto: 'El anfitrión pausó la partida.' });
    expect(leerAviso('🦆 Un pato.').texto).toBe('🦆 Un pato.');
    expect(leerAviso('Sin emoji.').texto).toBe('Sin emoji.');
    // El ⚠️ de en medio separa el riesgo de una tirada: ese sí hace falta.
    expect(leerAviso('🎲 Percepción, CD 12. ⚠️ Si falla: los ven.').texto).toContain('⚠️');
  });

  it('avisos y tiros libres seguidos se juntan en una sola tarjeta', () => {
    const tirada = { formula: '1d6', caras: 6 as const, dados: [3], descartados: [], modificador: 0, total: 3, natural20: false, natural1: false, texto: '3', pedidaPorDm: false };
    const m = (id: number, x: Partial<Mensaje>): Mensaje => ({ id, tipo: 'sistema', autorId: null, autor: 'DM', texto: 'x', creado: '', ...x });
    const libre = (id: number, autorId: string) => m(id, { tipo: 'tirada', autorId, tirada });
    const bloques = agrupar([m(1, {}), m(2, {}), m(3, { tipo: 'narracion' }), libre(4, 'a'), libre(5, 'a'), libre(6, 'b'), m(7, { texto: '⚔️ ¡Combate!' })]);
    expect(bloques.map((b) => b.tipo)).toEqual(['avisos', 'mensaje', 'libres', 'libres', 'mensaje']);
  });

  it('las posibilidades de una tirada, con ventaja, desventaja y los topes de un ataque', () => {
    const prueba = { tipo: 'prueba' as const, bono: 3, cd: 12 };
    expect(posibilidades(prueba, 'normal')).toEqual({ necesita: 9, pct: 60 });
    expect(posibilidades(prueba, 'ventaja')).toEqual({ necesita: 9, pct: 84 });
    expect(posibilidades(prueba, 'desventaja')).toEqual({ necesita: 9, pct: 36 });
    // Aunque la CA sea altísima, el 20 pega; aunque sea bajísima, el 1 falla.
    expect(posibilidades({ tipo: 'ataque', bono: 5 }, 'normal', 40)).toEqual({ necesita: 20, pct: 5 });
    expect(posibilidades({ tipo: 'ataque', bono: 5 }, 'normal', 3)).toEqual({ necesita: 2, pct: 95 });
    expect(posibilidades({ tipo: 'muerte', bono: 0 }, 'normal')).toEqual({ necesita: 10, pct: 55 });
    expect(posibilidades({ tipo: 'prueba', bono: 3 }, 'normal')).toBeNull();
  });

  it('en una tirada, verde es bueno para el grupo: si acierta un enemigo, es rojo', () => {
    const base = { formula: '1d20+4', caras: 20 as const, dados: [14], descartados: [], modificador: 4, total: 18, natural20: false, natural1: false, texto: '14 + 4 = 18', pedidaPorDm: true, etiqueta: 'Ataque' };
    const tarjeta = (autorId: string | null, exito: boolean) =>
      limpio(renderToString(<Chat mensajes={[{ id: 1, tipo: 'tirada', autorId, autor: autorId ? 'Breña Altamira' : 'Goblin 1', texto: 'x: 14 + 4 = 18 vs CA 14', creado: '', tirada: { ...base, exito } }]} jugadores={[]} nuevosDesde={0} parcial={null} />));
    expect(tarjeta('j0', true)).toContain('fam-bosque');
    expect(tarjeta('j0', false)).toContain('fam-rubi');
    expect(tarjeta(null, true)).toContain('fam-rubi');
    expect(tarjeta(null, false)).toContain('fam-bosque');
  });

  it('tu héroe siempre va primero en el grupo', () => {
    const e: EstadoSala = {
      campana: { id: 'c', nombre: 'P', tono: 'heroico', resumen: '', anfitrionId: 'j0' },
      yo: 'j2',
      jugadores: ['Ana', 'Beto', 'Caro'].map((nombre, i) => ({ id: `j${i}`, nombre, color: '#fff', anfitrion: i === 0, ausente: false, conectado: true, listo: false })),
      personajes: pregenerados.slice(0, 3).map((x, i) => ({ id: `p${i}`, jugadorId: `j${i}`, personaje: Personaje.parse(x.personaje) })),
      mensajes: [],
      imagenes: [],
      fichas: {},
      juego: EstadoJuego.parse({ iniciada: true }),
      pausada: false,
      gasto: { campana: 0, mes: 0, tope: 3 },
      votacion: null,
    };
    expect(actoresDe(e).grupo.map((a) => a.id)).toEqual(['p2', 'p0', 'p1']);
    expect(e.personajes.map((p) => p.id)).toEqual(['p0', 'p1', 'p2']); // sin tocar el estado
  });

  it('avisa que ya se puede subir de nivel', () => {
    expect(puedeSubir({ nivel: 1, xp: 299 })).toBe(false);
    expect(puedeSubir({ nivel: 1, xp: 300 })).toBe(true);
    expect(puedeSubir({ nivel: 5, xp: 99999 })).toBe(false);
  });
});

describe('la página que se manda', () => {
  it('va comprimida si el navegador lo entiende, y lo que lleva huella se guarda para siempre', async () => {
    // Dentro de una carpeta «assets» a propósito: solo cuenta la de la página, no dónde se instaló el proyecto.
    const tmp = mkdtempSync(join(tmpdir(), 'dist-'));
    const dist = join(tmp, 'assets', 'dist');
    const js = 'console.log("hola");'.repeat(50);
    mkdirSync(join(dist, 'assets'), { recursive: true });
    writeFileSync(join(dist, 'index.html'), '<!doctype html><title>Mesa</title>');
    writeFileSync(join(dist, 'assets/index-abc.js'), js);
    writeFileSync(join(dist, 'assets/index-abc.js.br'), brotliCompressSync(js));
    const { app } = await crearApp({ config, db: abrirDB(':memory:'), cliente: 'estatico', dist });
    try {
      await app.listen({ port: 0, host: '127.0.0.1' });
      const puerto = (app.server.address() as AddressInfo).port;
      // Con node:http: `fetch` descomprime solo y no dejaría ver cómo llegó.
      const pedir = (path: string, acepta: string) =>
        new Promise<{ estado?: number; cabeceras: Record<string, unknown>; cuerpo: Buffer }>((ok, mal) =>
          get({ host: '127.0.0.1', port: puerto, path, headers: { 'accept-encoding': acepta } }, (r) => {
            const partes: Buffer[] = [];
            r.on('data', (x) => partes.push(x)).on('end', () => ok({ estado: r.statusCode, cabeceras: r.headers, cuerpo: Buffer.concat(partes) }));
          }).on('error', mal),
        );
      const br = await pedir('/assets/index-abc.js', 'gzip, br');
      expect(br.estado).toBe(200);
      expect(br.cabeceras['content-encoding']).toBe('br');
      expect(brotliDecompressSync(br.cuerpo).toString()).toBe(js);
      expect(br.cabeceras['cache-control']).toContain('immutable');
      const normal = await pedir('/assets/index-abc.js', 'identity');
      expect(normal.cabeceras['content-encoding']).toBeUndefined();
      expect(normal.cuerpo.toString()).toBe(js);
      // La página en sí nunca se guarda: así todos ven la versión nueva al volver a entrar.
      const pagina = await pedir('/c/cualquiera', 'gzip, br');
      expect(pagina.estado).toBe(200);
      expect(pagina.cabeceras['cache-control']).not.toContain('immutable');
      expect((await pedir('/assets/no-existe.js', 'br')).estado).toBe(404);
    } finally {
      await app.close();
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});
