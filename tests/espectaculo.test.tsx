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
    expect(con).toContain('Toca cualquier número violeta');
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

describe('mecánicas en pantalla', async () => {
  const { BarraAcciones } = await import('../src/client/components/BarraAcciones');
  const { SesionCeroPanel } = await import('../src/client/components/Espectaculo');
  const ok = async () => ({ ok: true as const });
  const base = (juego: object, estadoPj: object = {}): EstadoSala => ({
    campana: { id: 'c', nombre: 'P', tono: 'heroico', resumen: '', anfitrionId: 'j0' },
    yo: 'j0',
    jugadores: [{ id: 'j0', nombre: 'Ana', color: '#f00', anfitrion: true, ausente: false, conectado: true, listo: false }],
    personajes: [{ id: 'p0', jugadorId: 'j0', personaje: { ...p, estado: { pv: 10, pvTemp: 0, condiciones: [], espaciosUsados: [], dadosGolpeUsados: 0, salvacionesMuerte: { exitos: 0, fallos: 0 }, recursos: {}, inspirado: false, ...estadoPj } } }],
    mensajes: [],
    imagenes: [],
    fichas: {},
    juego: EstadoJuego.parse({ iniciada: true, ...juego }),
    pausada: false,
    gasto: { campana: 0, mes: 0, tope: 3 },
    votacion: null,
  });
  const tirada = { id: 't1', personajeId: 'p0', jugadorId: 'j0', nombre: 'Breña', tipo: 'prueba', habilidad: 'atletismo', modo: 'normal', motivo: 'x', etiqueta: 'Tira Atletismo', bono: 5, cd: 15, riesgo: 'cae al río' };
  const barra = (e: EstadoSala) => limpio(renderToString(<BarraAcciones estado={e} esAnfitrion tengoPersonaje accion={ok} tirarPendiente={ok} forzar={ok} reintentar={ok} iniciar={ok} />));

  it('la tirada pedida dice qué se arriesga, avisa la desventaja y ofrece gastar inspiración', () => {
    const normal = barra(base({ tiradasPendientes: [tirada] }));
    expect(normal).toContain('Si fallas: cae al río');
    expect(normal).toContain('CD 15');
    expect(normal).not.toContain('Gastar mi inspiración');
    const envenenada = barra(base({ tiradasPendientes: [tirada] }, { condiciones: ['envenenado'], inspirado: true }));
    expect(envenenada).toContain('con desventaja');
    expect(envenenada).toContain('desventaja: 🤢 envenenado');
    expect(envenenada).toContain('Gastar mi inspiración');
  });

  it('sesión cero: el anfitrión elige; los demás solo ven y agregan temas', () => {
    const e = base({ iniciada: false, sesionCero: { dificultad: 'tranquila', enfoque: ['misterio'], evitar: ['Arañas'] } });
    const host = limpio(renderToString(<SesionCeroPanel estado={e} ajustar={ok} />));
    for (const t of ['Tranquila', 'Heroica', 'Letal', 'Arañas']) expect(host).toContain(t);
    expect(host).toContain('Quitar Arañas');
    expect(host).not.toContain('+ Arañas');
    const otro = limpio(renderToString(<SesionCeroPanel estado={{ ...e, yo: 'j1' }} ajustar={ok} />));
    expect(otro).toContain('la elige el anfitrión');
    expect(otro).not.toContain('Quitar Arañas');
    expect(otro).toContain('Tema a evitar');
  });
});

describe('la lista en pantalla', async () => {
  const { BarraAcciones } = await import('../src/client/components/BarraAcciones');
  const { Anfitrion } = await import('../src/client/components/Anfitrion');
  const { EscenarioColumna } = await import('../src/client/components/Escenario');
  const { ambienteDe } = await import('../src/client/ambiente');
  const ok = async () => ({ ok: true as const });
  const est = { pvTemp: 0, condiciones: [], espaciosUsados: [], dadosGolpeUsados: 0, salvacionesMuerte: { exitos: 0, fallos: 0 }, recursos: {}, inspirado: false };
  const base = (juego: object): EstadoSala => ({
    campana: { id: 'c', nombre: 'P', tono: 'heroico', resumen: '', anfitrionId: 'j0' },
    yo: 'j0',
    jugadores: ['Ana', 'Beto'].map((nombre, i) => ({ id: `j${i}`, nombre, color: '#f00', anfitrion: i === 0, ausente: false, conectado: true, listo: false })),
    personajes: [0, 1].map((i) => ({ id: `p${i}`, jugadorId: `j${i}`, personaje: { ...p, estado: { pv: 10, ...est } } })),
    mensajes: [],
    imagenes: [],
    fichas: {},
    juego: EstadoJuego.parse({ iniciada: true, ...juego }),
    pausada: false,
    gasto: { campana: 0, mes: 0, tope: 3 },
    votacion: null,
  });
  const barra = (e: EstadoSala) => limpio(renderToString(<BarraAcciones estado={e} esAnfitrion tengoPersonaje accion={ok} tirarPendiente={ok} forzar={ok} reintentar={ok} iniciar={ok} />));
  const deBeto = { id: 't1', personajeId: 'p1', jugadorId: 'j1', nombre: 'Beto PJ', tipo: 'prueba', habilidad: 'atletismo', modo: 'normal', motivo: 'x', etiqueta: 'Tira Atletismo', bono: 5, cd: 15, riesgo: 'cae' };

  it('🤝 se puede ayudar en la tirada de otro, y quien tira ve la ventaja', () => {
    expect(barra(base({ tiradasPendientes: [deBeto] }))).toContain('Ayudar (usa tu acción)');
    expect(barra(base({ tiradasPendientes: [deBeto], acciones: [{ jugadorId: 'j0', jugador: 'Ana', personaje: 'X', texto: 'algo' }] }))).not.toContain('Ayudar (usa');
    const ayudada = barra({ ...base({ tiradasPendientes: [{ ...deBeto, ayuda: 'Ana PJ' }] }), yo: 'j1' });
    expect(ayudada).toContain('con ventaja');
    expect(ayudada).toContain('🤝 ayuda de Ana PJ');
  });

  it('💰 botín para tomar con un toque', () => {
    const h = barra(base({ botin: [{ nombre: 'Flechas', cantidad: 20 }, { nombre: 'Llave', cantidad: 1 }] }));
    expect(h).toContain('20 × Flechas');
    expect(h).toContain('Tomar 1');
    expect(h).toContain('Todo');
  });

  it('los relojes de amenaza se ven en el escenario, con cuánto llevan', () => {
    const e = base({ relojes: [{ nombre: 'El molino despierta', actual: 2, total: 6, solo: false }] });
    const h = limpio(renderToString(<EscenarioColumna estado={e} ambiente={ambienteDe(e.juego)} moverFicha={() => {}} amplio={false} ampliar={() => {}} enlace={null} tocarEnemigo={() => {}} />));
    expect(h).toContain('El molino despierta: 2 de 6');
  });

  it('🏁 el anfitrión tiene los acuerdos de la mesa y terminar la sesión a mitad de partida', () => {
    const h = limpio(renderToString(<Anfitrion estado={base({ sesionCero: { dificultad: 'letal', enfoque: [], evitar: ['Payasos'] } })} anfitrion={ok} ajustarSesion={ok} cerrar={() => {}} />));
    expect(h).toContain('Acuerdos de la mesa');
    expect(h).toContain('Letal');
    expect(h).toContain('Quitar Payasos');
    expect(h).toContain('Terminar la sesión 1');
    expect(h).toContain('/api/campanas/c/exportar');
    expect(h).not.toContain('Antes de empezar');
  });

  it('📜 la tarjeta de fin de sesión se puede compartir', () => {
    const resumenSesion = { numero: 2, campana: 'La torre', historia: 'Pasaron cosas.', frase: '«¡Soy un pato!» — Tobi', xp: [{ nombre: 'Tobi', xp: 100 }], destacados: ['🍀 2 veintes naturales'] };
    const msj = [{ id: 1, tipo: 'sistema' as const, autorId: null, autor: 'Mesa', texto: '📜 La torre — Sesión 2', creado: '', resumenSesion }];
    const h = limpio(renderToString(<Chat mensajes={msj} jugadores={[]} nuevosDesde={0} parcial={null} />));
    for (const t of ['Fin de la sesión 2', 'Pasaron cosas.', 'Tobi +100 PX', '2 veintes naturales', '¡Soy un pato!', 'Compartir en el grupo']) expect(h).toContain(t);
  });
});
