import { afterEach, describe, expect, it } from 'vitest';
import { unzipSync, strFromU8 } from 'fflate';
import sharp from 'sharp';
import pregenerados from '../content/pregenerados.json';
import { EstadoJuego } from '../src/shared/juego';
import { Personaje, calcular, prepararPersonaje, validarPersonaje, nivelPorXp } from '../src/shared/personaje';
import { ejecutar, resolverTirada, salvacionMuerte, type Contexto } from '../src/server/dm/herramientas';
import { AVENTURAS } from '../src/server/dm/aventuras';
import { monstruoPorId } from '../src/shared/monstruos';
import { ProveedorMock } from '../src/server/llm';
import { crearPrecio, costo } from '../src/server/llm/precios';
import * as repo from '../src/server/game/repo';
import type { Jugador } from '../src/server/game/repo';
import { levantar } from './ayuda';

const pj = (id = 'brena') => ({ id: 'p0', jugadorId: 'j0', personaje: prepararPersonaje(Personaje.parse(pregenerados.find((p) => p.id === id)!.personaje)) });

describe('salvaciones de muerte', () => {
  it('éxitos, fallos, 1 y 20 naturales', () => {
    const a = pj();
    a.personaje.estado!.pv = 0;
    salvacionMuerte(a, 12);
    salvacionMuerte(a, 3);
    expect(a.personaje.estado!.salvacionesMuerte).toEqual({ exitos: 1, fallos: 1 });
    salvacionMuerte(a, 1);
    expect(a.personaje.estado!.condiciones).toContain('muerto');

    const b = pj();
    b.personaje.estado!.pv = 0;
    for (const d of [10, 15, 19]) salvacionMuerte(b, d);
    expect(b.personaje.estado!.condiciones).toContain('estable');

    const c = pj();
    c.personaje.estado!.pv = 0;
    c.personaje.estado!.condiciones = ['inconsciente'];
    expect(salvacionMuerte(c, 20)).toContain('Recupera 1 PG');
    expect(c.personaje.estado).toMatchObject({ pv: 1, condiciones: [] });
  });

  function ctx(dados: number[]): Contexto {
    const cola = [...dados];
    return {
      estado: EstadoJuego.parse({ iniciada: true }),
      personajes: [pj()],
      jugadores: [{ id: 'j0', nombre: 'Ana', ausente: 0 } as Jugador],
      imagenes: [],
      azar: (c) => Math.min(c, cola.shift() ?? 10),
      publicar: () => {},
    };
  }

  it('al llegar su turno a 0 PG, el servidor le pide la salvación; el daño a 0 PG suma fallos', () => {
    const c = ctx([10, 5, 8]); // iniciativas: goblin 10+2, Breña 5+2; luego salvación 8
    ejecutar(c, 'iniciar_combate', JSON.stringify({ monstruos: [{ id: 'goblin' }] }));
    ejecutar(c, 'aplicar_dano', JSON.stringify({ objetivo: 'Breña', cantidad: 50 }));
    expect(() => ejecutar(c, 'pedir_tirada', JSON.stringify({ personaje: 'Breña', tipo: 'salvacion', caracteristica: 'des', cd: 10, motivo: 'x' }))).toThrow('0 PG');
    expect(ejecutar(c, 'siguiente_turno', '{}')).toContain('salvación de muerte');
    const t = c.estado.tiradasPendientes[0];
    expect(t).toMatchObject({ tipo: 'muerte', etiqueta: 'Tira salvación de muerte' });
    expect(resolverTirada(c, t)).toContain('fallo');
    ejecutar(c, 'aplicar_dano', JSON.stringify({ objetivo: 'Breña', cantidad: 1 }));
    expect(c.personajes[0].personaje.estado!.salvacionesMuerte.fallos).toBe(2);
    expect(() => ejecutar(c, 'curar', JSON.stringify({ objetivo: 'Breña', cantidad: 5 }))).not.toThrow();
    expect(c.personajes[0].personaje.estado).toMatchObject({ pv: 5, salvacionesMuerte: { exitos: 0, fallos: 0 } });
    ejecutar(c, 'aplicar_dano', JSON.stringify({ objetivo: 'Breña', cantidad: 5 }));
    for (let i = 0; i < 3; i++) ejecutar(c, 'aplicar_dano', JSON.stringify({ objetivo: 'Breña', cantidad: 1 }));
    expect(c.personajes[0].personaje.estado!.condiciones).toContain('muerto');
    expect(() => ejecutar(c, 'curar', JSON.stringify({ objetivo: 'Breña', cantidad: 5 }))).toThrow('Revivir');
    expect(ejecutar(c, 'curar', JSON.stringify({ objetivo: 'Breña', cantidad: 1, revivir: true }))).toContain('PV 1');
  });
});

describe('subir de nivel', () => {
  it('niveles por experiencia', () => {
    expect([0, 299, 300, 900, 2700, 6500, 99999].map(nivelPorXp)).toEqual([1, 1, 2, 3, 4, 5, 5]);
  });
  it('valida mejoras de característica, estilos y habilidades extra del bardo', () => {
    const base = Personaje.parse(pregenerados.find((p) => p.id === 'zarel')!.personaje);
    expect(validarPersonaje({ ...base, mejoras: ['car'] })).toContain('Solo tienes 0 puntos de mejora de característica');
    expect(validarPersonaje({ ...base, estiloCombate: 'duelo' })).toContain('Tu clase aún no tiene estilo de combate');
    const nivel3 = { ...base, nivel: 3, xp: 900, habilidades: [...base.habilidades, 'historia', 'sigilo', 'medicina'], pericias: ['persuasion', 'engano'], conjuros: [...base.conjuros, 'curar-heridas', 'invisibilidad'] };
    expect(validarPersonaje(nivel3)).toEqual([]);
    const brena = Personaje.parse(pregenerados[0].personaje);
    expect(validarPersonaje({ ...brena, nivel: 4, xp: 2700, mejoras: ['fue', 'fue'] })).toEqual([]);
    expect(calcular({ ...brena, nivel: 4, mejoras: ['fue', 'fue'] }).puntuaciones.fue).toBe(18);
  });

  it('el servidor no deja subir sin experiencia, conserva la PX y suma la vida nueva', async () => {
    const srv = await levantar();
    try {
      const c = new srv.Cliente();
      await c.pedir('/api/acceso', { password: 'secreto' });
      const { datos } = await c.pedir('/api/campanas', { nombre: 'X', jugador: 'Ana', pin: '1111', rapida: true });
      const ruta = `/api/campanas/${datos.id}/personaje`;
      const actual = (await c.pedir(ruta)).datos.personaje as Personaje;
      const r1 = await c.pedir(ruta, { personaje: { ...actual, nivel: 2, xp: 300 } }, 'PUT');
      expect(r1).toMatchObject({ status: 400, datos: { error: 'Con 0 PX solo puedes llegar a nivel 1' } });
      // El DM da experiencia; el personaje lleva 3 PV de daño.
      const fila = repo.listarPersonajes(srv.db, datos.id)[0];
      fila.personaje.xp = 300;
      fila.personaje.estado!.pv -= 3;
      repo.guardarPersonaje(srv.db, datos.id, fila.jugadorId, fila.personaje);
      const antes = calcular(fila.personaje).pvMax;
      const r2 = await c.pedir(ruta, { personaje: { ...fila.personaje, nivel: 2, xp: 99999 } }, 'PUT');
      expect(r2.status).toBe(200);
      const despues = r2.datos.personaje as Personaje;
      expect(despues.xp).toBe(300);
      expect(despues.estado!.pv).toBe(antes - 3 + (calcular(despues).pvMax - antes));
    } finally {
      await srv.cerrar();
    }
  });
});

describe('aventuras', () => {
  it('hay 3 aventuras prehechas válidas y solo usan monstruos del catálogo', () => {
    expect(AVENTURAS.map((a) => a.id)).toEqual(['molino', 'mascaras', 'torre']);
    for (const a of AVENTURAS)
      for (const e of a.escenas) for (const enc of e.encuentros) for (const m of enc.monstruos) expect([a.id, m.id, monstruoPorId.has(m.id)]).toEqual([a.id, m.id, true]);
  });

  let srv: Awaited<ReturnType<typeof levantar>> | undefined;
  afterEach(async () => {
    await srv?.cerrar();
    srv = undefined;
  });
  const crear = async (cuerpo: object, proveedor = new ProveedorMock()) => {
    srv = await levantar(undefined, proveedor);
    const c = new srv.Cliente();
    await c.pedir('/api/acceso', { password: 'secreto' });
    const r = await c.pedir('/api/campanas', { nombre: 'X', jugador: 'Ana', pin: '1111', ...cuerpo });
    return { r, aventura: r.status === 200 ? (repo.leerAventura(srv.db, r.datos.id) as Record<string, unknown>) : null };
  };

  it('aventura sorpresa: la IA genera la estructura y se descartan monstruos inventados', async () => {
    const { aventura } = await crear({ idea: 'Unos piratas fantasma roban la luna' });
    expect(aventura).toMatchObject({ titulo: 'La aventura sorpresa del mock' });
    const ids = (aventura!.escenas as { encuentros: { monstruos: { id: string }[] }[] }[]).flatMap((e) => e.encuentros.flatMap((x) => x.monstruos.map((m) => m.id)));
    expect(ids).not.toContain('dragon-inventado');
    expect(ids).toContain('goblin');
  });

  it('bosquejo propio: JSON directo sin gastar IA, texto ordenado por la IA o, si falla, tal cual', async () => {
    const json = JSON.stringify({ ...AVENTURAS[1], titulo: 'Mi feria' });
    let res = await crear({ bosquejo: json });
    expect(res.aventura).toMatchObject({ titulo: 'Mi feria' });
    expect(srv!.proveedor.llamadas).toBe(0);
    await srv!.cerrar();

    const texto = '# El faro maldito\nUn faro que se apaga cada noche. El farero esconde a su hija, que es una sirena. Final: liberarla al mar.';
    res = await crear({ bosquejo: texto });
    expect(res.aventura).toMatchObject({ titulo: 'La aventura sorpresa del mock', bosquejoOriginal: texto });
    await srv!.cerrar();

    res = await crear(
      { bosquejo: texto },
      new ProveedorMock(() => {
        throw new Error('modelo caído');
      }),
    );
    expect(res.r.status).toBe(200);
    expect(res.aventura).toMatchObject({ titulo: 'El faro maldito', bosquejo: texto });
  });
});

describe('exportar y configuración', () => {
  it('el anfitrión exporta la campaña completa en zip, sin PINs', async () => {
    const srv = await levantar();
    try {
      const [ana, beto] = [new srv.Cliente(), new srv.Cliente()];
      for (const c of [ana, beto]) await c.pedir('/api/acceso', { password: 'secreto' });
      const { datos } = await ana.pedir('/api/campanas', { nombre: 'La cripta', jugador: 'Ana', pin: '1111', rapida: true });
      await beto.pedir(`/api/campanas/${datos.id}/entrar`, { nombre: 'Beto', pin: '2222', invitacion: datos.invitacion });
      const foto = await sharp({ create: { width: 50, height: 50, channels: 3, background: 'blue' } }).png().toBuffer();
      const img = (await ana.pedir(`/api/campanas/${datos.id}/imagenes`, foto)).datos.imagen;
      expect((await beto.pedir(`/api/campanas/${datos.id}/exportar`)).status).toBe(403);
      const r = await ana.pedir(`/api/campanas/${datos.id}/exportar`);
      expect(r.status).toBe(200);
      const zip = unzipSync(new Uint8Array(r.datos as unknown as Buffer));
      const json = JSON.parse(strFromU8(zip['campana.json']));
      expect(json.campana.nombre).toBe('La cripta');
      expect(json.personajes).toHaveLength(2);
      expect(JSON.stringify(json)).not.toContain('pin_hash');
      expect(zip[`imagenes/${img.id}.webp`].length).toBeGreaterThan(0);
    } finally {
      await srv.cerrar();
    }
  });

  it('modelos locales (Ollama) cuestan 0; se pueden fijar precios propios', () => {
    const uso = { cacheHit: 0, cacheMiss: 1_000_000, salida: 1_000_000 };
    expect(crearPrecio({ baseUrl: 'http://localhost:11434/v1' })('qwen2.5:7b', uso)).toBe(0);
    expect(crearPrecio({ baseUrl: 'https://openrouter.ai/api/v1', entrada: 0.1, salida: 0.2 })('algun-modelo', uso)).toBeCloseTo(0.3);
    expect(crearPrecio({ baseUrl: 'https://api.deepseek.com' })('deepseek-flash', uso)).toBeCloseTo(1.5);
    expect(crearPrecio({ baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai/' })('gemini-flash', uso)).toBe(0);
    expect(costo('z-ai/glm-5.3:free', uso)).toBe(0);
  });

  it('el máximo de jugadores es configurable', async () => {
    const srv = await levantar();
    try {
      const host = new srv.Cliente();
      await host.pedir('/api/acceso', { password: 'secreto' });
      const { datos } = await host.pedir('/api/campanas', { nombre: 'X', jugador: 'J0', pin: '1111' });
      for (let i = 1; i < 8; i++) {
        const c = new srv.Cliente();
        await c.pedir('/api/acceso', { password: 'secreto' });
        expect((await c.pedir(`/api/campanas/${datos.id}/entrar`, { nombre: `J${i}`, pin: '1111', invitacion: datos.invitacion })).status).toBe(200);
      }
      const extra = new srv.Cliente();
      await extra.pedir('/api/acceso', { password: 'secreto' });
      expect((await extra.pedir(`/api/campanas/${datos.id}/entrar`, { nombre: 'J9', pin: '1111', invitacion: datos.invitacion })).status).toBe(409);
    } finally {
      await srv.cerrar();
    }
  });
});

describe('enlace fijo', () => {
  it('con URL_PUBLICA, el anfitrión recibe la dirección pública para invitar', async () => {
    const { levantar: lev, esperar: esp } = await import('./ayuda');
    const srv = await lev(undefined, undefined, { URL_PUBLICA: 'https://mi-pc.tailnet.ts.net' });
    try {
      const ana = new srv.Cliente();
      await ana.pedir('/api/acceso', { password: 'secreto' });
      const { datos } = await ana.pedir('/api/campanas', { nombre: 'Fija', jugador: 'Ana', pin: '1111', rapida: true });
      const e = await esp<import('../src/shared/types').EstadoSala>(ana.sala(datos.id), 'estado');
      expect(e.campana.urlPublica).toBe('https://mi-pc.tailnet.ts.net');
    } finally {
      await srv.cerrar();
    }
  });
});

describe('mesas en juego', () => {
  it('quien abre el enlace fijo ve la mesa con gente conectada y puede unirse; las vacías no aparecen', async () => {
    const { levantar: lev, esperar: esp } = await import('./ayuda');
    const srv = await lev();
    try {
      const ana = new srv.Cliente();
      await ana.pedir('/api/acceso', { password: 'secreto' });
      const { datos } = await ana.pedir('/api/campanas', { nombre: 'La de Ana', jugador: 'Ana', pin: '1111', rapida: true });
      await ana.pedir('/api/campanas', { nombre: 'Vieja', jugador: 'Ana', pin: '1111', rapida: true });
      const beto = new srv.Cliente();
      expect((await beto.pedir('/api/mesas')).status).toBe(401); // sin la contraseña del sitio, nada
      await beto.pedir('/api/acceso', { password: 'secreto' });
      expect((await beto.pedir('/api/mesas')).datos.mesas).toEqual([]);

      const s = ana.sala(datos.id);
      await esp(s, 'estado');
      const { mesas } = (await beto.pedir('/api/mesas')).datos;
      expect(mesas).toEqual([{ nombre: 'La de Ana', invitacion: datos.invitacion, conectados: ['Ana'] }]);
      const r = await beto.pedir(`/api/campanas/${datos.id}/entrar`, { nombre: 'Beto', pin: '2222', invitacion: mesas[0].invitacion });
      expect(r.datos.nuevo).toBe(true);

      s.disconnect();
      for (let i = 0; i < 50 && (await beto.pedir('/api/mesas')).datos.mesas.length; i++) await new Promise((f) => setTimeout(f, 20));
      expect((await beto.pedir('/api/mesas')).datos.mesas).toEqual([]);
    } finally {
      await srv.cerrar();
    }
  });
});

describe('borrar todas las partidas', () => {
  it('solo desde la PC de la mesa: deja respaldo, saca a los conectados y conserva el gasto de IA', async () => {
    const { levantar: lev, esperar: esp } = await import('./ayuda');
    const { existsSync } = await import('node:fs');
    const srv = await lev();
    try {
      const ana = new srv.Cliente();
      await ana.pedir('/api/acceso', { password: 'secreto' });
      expect((await ana.pedir('/api/sesion')).datos.local).toBe(true);
      const { datos } = await ana.pedir('/api/campanas', { nombre: 'Una', jugador: 'Ana', pin: '1111', rapida: true });
      await ana.pedir('/api/campanas', { nombre: 'Otra', jugador: 'Ana', pin: '1111', rapida: true });
      srv.db.prepare("INSERT INTO llm_usage (campana_id, tipo, modelo, cache_hit, cache_miss, salida, usd) VALUES (?, 'turno', 'x', 0, 1, 1, 0.5)").run(datos.id);
      const s = ana.sala(datos.id);
      await esp(s, 'estado');
      const aviso = esp<string>(s, 'error_sala');

      // Lo que llega por el túnel (Tailscale Funnel / Cloudflare) no puede borrar, aunque tenga la contraseña.
      for (const marca of [{ 'tailscale-funnel-request': '?1', 'x-forwarded-for': '1.2.3.4' }, { 'cf-connecting-ip': '1.2.3.4' }] as Record<string, string>[]) {
        const r = await fetch(srv.url + '/api/admin/borrar-todo', {
          method: 'POST',
          headers: { cookie: ana.cookie, 'content-type': 'application/json', ...marca },
          body: JSON.stringify({ confirmar: true }),
        });
        expect(r.status).toBe(403);
        const ses = await fetch(srv.url + '/api/sesion', { headers: { cookie: ana.cookie, ...marca } });
        expect((await ses.json()).local).toBe(false);
      }
      expect((await ana.pedir('/api/admin/borrar-todo', {})).status).toBe(400); // sin confirmar, nada
      expect((srv.db.prepare('SELECT COUNT(*) AS n FROM campaigns').get() as { n: number }).n).toBe(2);

      const r = await ana.pedir('/api/admin/borrar-todo', { confirmar: true });
      expect(r.datos.borradas).toBe(2);
      expect(await aviso).toContain('borró todas las partidas');
      expect(existsSync(`${r.datos.respaldo}/mesa.db`)).toBe(true);
      for (const tabla of ['campaigns', 'players', 'messages', 'characters', 'images']) {
        expect((srv.db.prepare(`SELECT COUNT(*) AS n FROM ${tabla}`).get() as { n: number }).n).toBe(0);
      }
      expect((srv.db.prepare('SELECT SUM(usd) AS t FROM llm_usage').get() as { t: number }).t).toBe(0.5);
      expect((await ana.pedir(`/api/campanas/${datos.id}`)).status).toBe(404);
      expect((await ana.pedir('/api/mesas')).datos.mesas).toEqual([]);
    } finally {
      await srv.cerrar();
    }
  });
});
