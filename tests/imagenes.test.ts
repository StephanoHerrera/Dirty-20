import { afterEach, describe, expect, it } from 'vitest';
import sharp from 'sharp';
import { existsSync } from 'node:fs';
import { procesar, tipoReal, rutaImagen } from '../src/server/imagenes';
import { ProveedorMock, type PeticionLLM, type RespuestaLLM } from '../src/server/llm';
import * as repo from '../src/server/game/repo';
import type { Imagen } from '../src/shared/imagenes';
import type { EstadoSala } from '../src/shared/types';
import { esperar, levantar } from './ayuda';

/** Una foto "de celular": JPG grande con EXIF (incluye datos de cámara). */
const fotoConExif = () =>
  sharp({ create: { width: 3000, height: 2000, channels: 3, background: '#884422' } })
    .jpeg()
    .withExif({ IFD0: { Make: 'CamaraEspia', Model: 'GPS-9000' } })
    .toBuffer();

describe('procesamiento de imágenes', () => {
  it('reconoce el tipo real por sus bytes', async () => {
    expect(tipoReal(await sharp({ create: { width: 2, height: 2, channels: 3, background: 'red' } }).png().toBuffer())).toBe('png');
    expect(tipoReal(await fotoConExif())).toBe('jpeg');
    expect(tipoReal(await sharp({ create: { width: 2, height: 2, channels: 3, background: 'red' } }).webp().toBuffer())).toBe('webp');
    expect(tipoReal(Buffer.from('<?php echo "hola"; ?> esto no es imagen'))).toBeNull();
    expect(tipoReal(await sharp({ create: { width: 2, height: 2, channels: 3, background: 'red' } }).gif().toBuffer())).toBeNull();
  });

  it('convierte a WebP, reduce a 1600 px, hace miniatura y quita los metadatos', async () => {
    const original = await fotoConExif();
    expect((await sharp(original).metadata()).exif).toBeDefined();
    const p = await procesar(original);
    const g = await sharp(p.grande).metadata();
    expect([g.format, g.width, g.height]).toEqual(['webp', 1600, 1067]);
    expect(g.exif).toBeUndefined();
    const m = await sharp(p.mini).metadata();
    expect([m.format, m.width]).toEqual(['webp', 320]);
    expect(Math.max((await sharp(p.paraIA).metadata()).width!, 0)).toBe(768);
  });

  it('rechaza archivos dañados o disfrazados', async () => {
    await expect(procesar(Buffer.from('no soy una imagen'))).rejects.toThrow('PNG, JPG o WebP');
    const truncada = (await fotoConExif()).subarray(0, 200);
    await expect(procesar(truncada)).rejects.toThrow();
  });
});

type Srv = Awaited<ReturnType<typeof levantar>>;
let srv: Srv | undefined;
afterEach(async () => {
  await srv?.cerrar();
  srv = undefined;
});

async function mesa(guion?: (p: PeticionLLM, n: number) => Partial<RespuestaLLM>) {
  srv = await levantar(undefined, new ProveedorMock(guion));
  const [ana, beto] = [new srv.Cliente(), new srv.Cliente()];
  for (const c of [ana, beto]) await c.pedir('/api/acceso', { password: 'secreto' });
  const { datos } = await ana.pedir('/api/campanas', { nombre: 'Img', jugador: 'Ana', pin: '1111', rapida: true });
  await beto.pedir(`/api/campanas/${datos.id}/entrar`, { nombre: 'Beto', pin: '2222', invitacion: datos.invitacion });
  const s = srv;
  const id = datos.id as string;
  const subir = async (c = ana, query = '') => {
    const r = await c.pedir(`/api/campanas/${id}/imagenes${query}`, await fotoConExif());
    return r.datos.imagen as Imagen;
  };
  const esperarDescripcion = async (imgId: string) => {
    for (let i = 0; i < 50; i++) {
      const lista = (await ana.pedir(`/api/campanas/${id}/imagenes`)).datos.imagenes as Imagen[];
      const x = lista.find((y) => y.id === imgId);
      if (x?.estado === 'lista') return x;
      await new Promise((r) => setTimeout(r, 20));
    }
    throw new Error('no se describió');
  };
  return { srv: s, id, ana, beto, subir, esperarDescripcion };
}

describe('biblioteca de imágenes', () => {
  it('sube, guarda en disco y la IA la describe una sola vez', async () => {
    const m = await mesa();
    const subida = await m.subir();
    expect(subida).toMatchObject({ estado: 'describiendo', ancho: 1600, alto: 1067 });
    expect(existsSync(rutaImagen(m.srv.dataDir, m.id, subida.id))).toBe(true);
    expect(existsSync(rutaImagen(m.srv.dataDir, m.id, subida.id, true))).toBe(true);
    const lista = await m.esperarDescripcion(subida.id);
    expect(lista).toMatchObject({ nombre: 'Imagen misteriosa', tipo: 'lugar', etiquetas: ['misterio', 'fantasía'] });
    const llamadasImagen = m.srv.proveedor.peticiones.filter((p) => Array.isArray(p.mensajes[1]?.content));
    expect(llamadasImagen).toHaveLength(1);
    const uso = m.srv.db.prepare("SELECT COUNT(*) AS n FROM llm_usage WHERE tipo = 'imagen'").get() as { n: number };
    expect(uso.n).toBe(1);
    // El jugador corrige lo que propuso la IA.
    const r = await m.ana.pedir(`/api/campanas/${m.id}/imagenes/${subida.id}`, { nombre: 'Mapa del molino', tipo: 'mapa', etiquetas: ['molino'] }, 'PATCH');
    expect(r.datos.imagen).toMatchObject({ nombre: 'Mapa del molino', tipo: 'mapa' });
    // La imagen se sirve como WebP y sin metadatos.
    const archivo = await m.beto.pedir(`/api/imagenes/${subida.id}?mini=1`);
    expect((await sharp(archivo.datos as unknown as Buffer).metadata()).format).toBe('webp');
  });

  it('respeta el tipo elegido y el nombre del jugador; si la IA falla, no bloquea', async () => {
    const m = await mesa(() => {
      throw new Error('sin IA');
    });
    const x = await m.subir(m.ana, '?tipo=objeto&nombre=Espada%20rota');
    const lista = await m.esperarDescripcion(x.id);
    expect(lista).toMatchObject({ nombre: 'Espada rota', tipo: 'objeto', descripcion: '' });
  });

  it('rechaza más de 8 MB y archivos que no son imagen', async () => {
    const m = await mesa();
    const grande = await m.ana.pedir(`/api/campanas/${m.id}/imagenes`, Buffer.alloc(8 * 1024 * 1024 + 10, 1));
    expect(grande).toMatchObject({ status: 413, datos: { error: 'La imagen pesa más de 8 MB' } });
    const falsa = await m.ana.pedir(`/api/campanas/${m.id}/imagenes`, Buffer.from('MZ ejecutable disfrazado de foto.png'));
    expect(falsa.status).toBe(415);
  });

  it('las secretas solo las ve quien las subió (y el DM) hasta revelarlas', async () => {
    const m = await mesa();
    const x = await m.subir(m.beto, '?secreta=1&tipo=objeto');
    await m.esperarDescripcion(x.id).catch(() => {});
    const verAna = (await m.ana.pedir(`/api/campanas/${m.id}/imagenes`)).datos.imagenes as Imagen[];
    expect(verAna.some((i) => i.id === x.id)).toBe(false);
    expect((await m.ana.pedir(`/api/imagenes/${x.id}`)).status).toBe(404);
    expect((await m.beto.pedir(`/api/imagenes/${x.id}`)).status).toBe(200);
    expect((await m.ana.pedir(`/api/campanas/${m.id}/imagenes/${x.id}`, { secreta: false }, 'PATCH')).status).toBe(404);
    // El DM sí la conoce.
    expect(m.srv.motor['o'].imagenes!(m.id).some((i) => i.id === x.id && i.secreta)).toBe(true);
    await m.beto.pedir(`/api/campanas/${m.id}/imagenes/${x.id}`, { secreta: false }, 'PATCH');
    expect((await m.ana.pedir(`/api/imagenes/${x.id}`)).status).toBe(200);
    // Alguien de fuera de la campaña nunca la ve.
    const extrano = new m.srv.Cliente();
    await extrano.pedir('/api/acceso', { password: 'secreto' });
    expect((await extrano.pedir(`/api/imagenes/${x.id}`)).status).toBe(404);
  });

  it('el DM recibe la lista con descripciones y puede mostrar una imagen, revelándola', async () => {
    let imgId = '';
    const m = await mesa((p, n) => {
      if (p.json) return { contenido: JSON.stringify({ nombre: 'Daga de obsidiana', descripcion: 'Daga negra.', etiquetas: [], tipo: 'objeto' }) };
      if (n === 2) return { contenido: '', llamadas: [{ id: 'a', nombre: 'mostrar_imagen', argumentos: JSON.stringify({ id: imgId }) }] };
      return { contenido: 'Brilla en la oscuridad.\nSUGERENCIAS:\n- a\n- b\n- c' };
    });
    imgId = (await m.subir(m.beto, '?secreta=1')).id;
    await m.esperarDescripcion(imgId).catch(() => {});
    const s = m.ana.sala(m.id);
    await esperar<EstadoSala>(s, 'estado');
    const aviso = esperar<Imagen[]>(s, 'imagenes', (l) => l.some((i) => i.id === imgId));
    await s.emitWithAck('anfitrion', { accion: 'iniciar' });
    await m.srv.motor.esperar(m.id);
    const prompt = m.srv.proveedor.peticiones.find((p) => p.herramientas)!.mensajes[1].content as string;
    expect(prompt).toContain(`${imgId} [objeto, secreta`);
    expect(prompt).toContain('Daga de obsidiana: Daga negra.');
    expect(repo.leerEstado(m.srv.db, m.id).escena.imagenId).toBe(imgId);
    expect((await aviso).find((i) => i.id === imgId)!.secreta).toBe(false);
  });

  it('las fichas del mapa se mueven y se sincronizan', async () => {
    const m = await mesa();
    const mapa = await m.subir(m.ana, '?tipo=mapa');
    const [sa, sb] = [m.ana.sala(m.id), m.beto.sala(m.id)];
    // Se escucha a los dos desde el principio: si no, el «estado» del segundo puede llegar antes y perderse.
    await Promise.all([esperar<EstadoSala>(sa, 'estado'), esperar<EstadoSala>(sb, 'estado')]);
    const recibido = esperar<{ id: string; x: number }>(sb, 'ficha');
    expect(await sa.emitWithAck('mover_ficha', { mapa: mapa.id, id: 'pj-1', x: 0.25, y: 0.75 })).toEqual({ ok: true });
    expect(await recibido).toMatchObject({ id: 'pj-1', x: 0.25 });
    expect((await sa.emitWithAck('mover_ficha', { mapa: mapa.id, id: 'pj-1', x: 2, y: 0 })).ok).toBe(false);
    const recarga = m.beto.sala(m.id);
    expect((await esperar<EstadoSala>(recarga, 'estado')).fichas[mapa.id]['pj-1']).toEqual({ x: 0.25, y: 0.75 });
  });

  it('borrar quita archivos y la saca de la escena', async () => {
    const m = await mesa();
    const x = await m.subir();
    expect((await m.ana.pedir(`/api/campanas/${m.id}/imagenes/${x.id}/escena`, {})).status).toBe(200);
    expect(repo.leerEstado(m.srv.db, m.id).escena.imagenId).toBe(x.id);
    expect((await m.beto.pedir(`/api/campanas/${m.id}/imagenes/${x.id}`, undefined, 'DELETE')).status).toBe(403);
    // Cualquier jugador puede mostrar a todos una imagen que ve.
    const deBeto = await m.subir(m.beto);
    expect((await m.beto.pedir(`/api/campanas/${m.id}/imagenes/${deBeto.id}/escena`, {})).status).toBe(200);
    expect(repo.leerEstado(m.srv.db, m.id).escena.imagenId).toBe(deBeto.id);
    // Cualquiera puede dejar de mostrarla (vuelve el paisaje); la imagen sigue en la biblioteca. Alguien de fuera, no.
    const fuera = new m.srv.Cliente();
    await fuera.pedir('/api/acceso', { password: 'secreto' });
    expect((await fuera.pedir(`/api/campanas/${m.id}/escena`, undefined, 'DELETE')).status).toBe(401);
    expect(repo.leerEstado(m.srv.db, m.id).escena.imagenId).toBe(deBeto.id);
    expect((await m.beto.pedir(`/api/campanas/${m.id}/escena`, undefined, 'DELETE')).status).toBe(200);
    expect(repo.leerEstado(m.srv.db, m.id).escena.imagenId).toBeUndefined();
    expect((await m.beto.pedir(`/api/imagenes/${deBeto.id}`)).status).toBe(200);
    expect((await m.ana.pedir(`/api/campanas/${m.id}/imagenes/${x.id}/escena`, {})).status).toBe(200);
    expect((await m.ana.pedir(`/api/campanas/${m.id}/imagenes/${x.id}`, undefined, 'DELETE')).status).toBe(200);
    expect(existsSync(rutaImagen(m.srv.dataDir, m.id, x.id))).toBe(false);
    expect(repo.leerEstado(m.srv.db, m.id).escena.imagenId).toBeUndefined();
  });
});
