import { io as conectar, type Socket } from 'socket.io-client';
import type { AddressInfo } from 'node:net';
import { abrirDB } from '../src/server/db';
import { crearApp } from '../src/server/app';
import type { Config } from '../src/server/config';
import type { Azar } from '../src/shared/dice';
import { ProveedorMock } from '../src/server/llm';

export const config: Config = {
  APP_PASSWORD: 'secreto',
  PORT: 0,
  NODE_ENV: 'test',
  DATA_DIR: 'data',
  LLM_PROVIDER: 'mock',
  LLM_BASE_URL: '',
  LLM_MODEL: '',
  LLM_API_KEY: '',
  MAX_USD_MES: 3,
};

/** Levanta el servidor real en un puerto libre con base de datos en memoria. */
export async function levantar(azar?: Azar, proveedor = new ProveedorMock()) {
  const db = abrirDB(':memory:');
  const ctx = await crearApp({ config, db, cliente: 'ninguno', azar, proveedor });
  await ctx.app.listen({ port: 0, host: '127.0.0.1' });
  const url = `http://127.0.0.1:${(ctx.app.server.address() as AddressInfo).port}`;
  const sockets: Socket[] = [];

  /** Navegador mínimo: guarda cookies entre peticiones. */
  class Cliente {
    cookies = new Map<string, string>();
    get cookie() {
      return [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; ');
    }
    async pedir(ruta: string, cuerpo?: unknown, metodo?: string) {
      const r = await fetch(url + ruta, {
        method: metodo ?? (cuerpo === undefined ? 'GET' : 'POST'),
        headers: { cookie: this.cookie, ...(cuerpo === undefined ? {} : { 'content-type': 'application/json' }) },
        body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
      });
      for (const c of r.headers.getSetCookie()) {
        const [par] = c.split(';');
        const i = par.indexOf('=');
        this.cookies.set(par.slice(0, i), par.slice(i + 1));
      }
      return { status: r.status, datos: await r.json() };
    }
    sala(campanaId: string) {
      const s = conectar(url, { auth: { campanaId }, extraHeaders: { cookie: this.cookie }, transports: ['websocket'], forceNew: true });
      sockets.push(s);
      return s;
    }
  }

  return {
    ...ctx,
    db,
    proveedor,
    url,
    Cliente,
    cerrar: async () => {
      sockets.forEach((s) => s.disconnect());
      await ctx.app.close();
    },
  };
}

export const esperar = <T>(s: Socket, evento: string, filtro: (x: T) => boolean = () => true) =>
  new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`Sin evento ${evento}`)), 5000);
    const f = (x: T) => {
      if (!filtro(x)) return;
      clearTimeout(t);
      s.off(evento, f);
      resolve(x);
    };
    s.on(evento, f);
  });
