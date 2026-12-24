import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import pregenerados from '../content/pregenerados.json';
import { Personaje } from '../src/shared/personaje';
import { EstadoJuego } from '../src/shared/juego';
import type { EstadoSala } from '../src/shared/types';
import { Hoja, leerFormula } from '../src/client/components/Hoja';
import { CodigoQR, DadoAnimado, SalaEspera, TituloCapitulo } from '../src/client/components/Espectaculo';
import { Chat } from '../src/client/components/Chat';
import { esperar, levantar } from './ayuda';

const limpio = (h: string) => h.replace(/<!-- -->/g, '');
const p = Personaje.parse(pregenerados[0].personaje);

describe('mesa más viva', () => {
  it('la hoja deja tirar habilidades, salvaciones, iniciativa y ataques con su bono', () => {
    const sin = limpio(renderToString(<Hoja p={p} />));
    expect(sin).not.toContain('Tirar Sigilo');
    const con = limpio(renderToString(<Hoja p={p} tirar={() => {}} />));
    for (const t of ['Tirar Sigilo', 'Tirar iniciativa', 'Tirar salvación de Fuerza', 'Tirar ataque con', 'Tirar daño de']) expect(con).toContain(t);
    expect(con).toContain('Toca un bono');
  });

  it('lee fórmulas de daño solo con dados que existen', () => {
    expect(leerFormula('1d8+3')).toEqual({ cantidad: 1, caras: 8, modificador: 3 });
    expect(leerFormula('2d6 − 1')).toEqual({ cantidad: 2, caras: 6, modificador: -1 });
    expect(leerFormula('1d7')).toBeNull();
    expect(leerFormula('especial')).toBeNull();
  });

  it('dado animado, título de capítulo, botón de voz y código QR', () => {
    const tirada = { formula: '1d20', caras: 20 as const, dados: [20], descartados: [], modificador: 0, total: 20, natural20: true, natural1: false, texto: '20', pedidaPorDm: false };
    expect(renderToString(<DadoAnimado t={{ clave: 1, autor: 'Ana', tirada }} cerrar={() => {}} />)).toContain('Ana sacó 20');
    expect(limpio(renderToString(<TituloCapitulo lugar="El molino" objetivo="Entrar" cerrar={() => {}} />))).toContain('El molino');
    const msj = [{ id: 1, tipo: 'narracion' as const, autorId: null, autor: 'DM', texto: 'Llueve.', creado: '' }];
    expect(renderToString(<Chat mensajes={msj} jugadores={[]} nuevosDesde={0} parcial={null} leer={() => {}} />)).toContain('Leer en voz alta');
    expect(renderToString(<Chat mensajes={msj} jugadores={[]} nuevosDesde={0} parcial={null} />)).not.toContain('Leer en voz alta');
    const qr = renderToString(<CodigoQR texto="https://ejemplo.ts.net/unirse/abc" />);
    expect(qr.match(/<rect/g)!.length).toBeGreaterThan(100);
  });

  it('sala de espera: quién está listo y el QR solo para quien tiene el enlace', () => {
    const e: EstadoSala = {
      campana: { id: 'c', nombre: 'P', tono: 'heroico', resumen: '', anfitrionId: 'j0' },
      yo: 'j0',
      jugadores: [
        { id: 'j0', nombre: 'Ana', color: '#f00', anfitrion: true, ausente: false, conectado: true, listo: true },
        { id: 'j1', nombre: 'Beto', color: '#0f0', anfitrion: false, ausente: false, conectado: true, listo: false },
      ],
      personajes: [{ id: 'p0', jugadorId: 'j0', personaje: p }],
      mensajes: [],
      imagenes: [],
      fichas: {},
      juego: EstadoJuego.parse({}),
      pausada: false,
      gasto: { campana: 0, mes: 0, tope: 3 },
      votacion: null,
    };
    const host = limpio(renderToString(<SalaEspera estado={e} enlace="https://x/unirse/1" marcarListo={() => {}} />));
    expect(host).toContain('1 de 2 listos');
    expect(host).toContain('Ya no estoy listo');
    expect(host).toContain('Sin personaje todavía');
    expect(host).toContain('Mostrar código QR');
    expect(limpio(renderToString(<SalaEspera estado={e} enlace={null} marcarListo={() => {}} />))).not.toContain('código QR');
  });

  it('el servidor avisa a todos quién marcó «Estoy listo»', async () => {
    const srv = await levantar();
    try {
      const ana = new srv.Cliente();
      await ana.pedir('/api/acceso', { password: 'secreto' });
      const { datos } = await ana.pedir('/api/campanas', { nombre: 'X', jugador: 'Ana', pin: '1111', rapida: true });
      const s = ana.sala(datos.id);
      await esperar(s, 'estado');
      const aviso = esperar<{ nombre: string; listo: boolean }[]>(s, 'jugadores', (js) => js.some((x) => x.listo));
      expect(await s.emitWithAck('listo', { valor: true })).toEqual({ ok: true });
      expect((await aviso).find((x) => x.nombre === 'Ana')!.listo).toBe(true);
    } finally {
      await srv.cerrar();
    }
  });
});
