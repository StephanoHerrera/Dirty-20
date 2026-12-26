import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import pregenerados from '../content/pregenerados.json';
import { CLASES, RAZAS } from '../src/shared/contenido';
import { Personaje } from '../src/shared/personaje';
import { personajeSorpresa } from '../src/client/generadores';
import { Hoja } from '../src/client/components/Hoja';
import { MiPersonaje } from '../src/client/components/MiPersonaje';
import { PasoCaracteristicas, PasoClase, PasoRaza } from '../src/client/pages/asistente/Pasos1a3';
import { PasoEquipo, PasoIdentidad, PasoResumen, PasoTrasfondo } from '../src/client/pages/asistente/Pasos4a7';

const nada = () => {};

/** Renderiza en el servidor: atrapa errores de pantalla sin navegador. */
describe('pantallas del personaje', () => {
  it('la hoja se muestra para cada pregenerado', () => {
    for (const { personaje } of pregenerados) {
      const p = Personaje.parse(personaje);
      const html = renderToString(<Hoja p={p} />);
      expect(html).toContain(p.nombre.replace('«', '&#171;').split(' ')[0]);
      expect(html).toContain('CA');
    }
  });

  it('cada paso del asistente se dibuja con personajes de todas las razas y clases', () => {
    const vistos = new Set<string>();
    for (let i = 0; i < 40; i++) {
      const p = personajeSorpresa();
      vistos.add(p.raza).add(p.clase);
      for (const el of [
        <PasoRaza p={p} cambiar={nada} />,
        <PasoClase p={p} cambiar={nada} />,
        <PasoCaracteristicas p={p} cambiar={nada} tiradas={null} setTiradas={nada} />,
        <PasoTrasfondo p={p} cambiar={nada} />,
        <PasoEquipo p={p} cambiar={nada} />,
        <PasoIdentidad p={p} cambiar={nada} />,
        <PasoResumen p={p} />,
      ])
        expect(renderToString(el).length).toBeGreaterThan(100);
    }
    expect(vistos.size).toBeGreaterThan(RAZAS.length + CLASES.length - 6);
  }, 60_000);

  it('el asistente aguanta un personaje vacío', () => {
    const vacio = { ...personajeSorpresa(), raza: '', clase: '', trasfondo: '', subraza: undefined, equipo: [], habilidades: [], trucos: [], conjuros: [] };
    expect(renderToString(<PasoRaza p={vacio} cambiar={nada} />)).toContain('Elfo');
    expect(renderToString(<Hoja p={vacio} compacta />)).toContain('Elige raza y clase');
    expect(renderToString(<PasoResumen p={vacio} />)).toContain('Raza desconocida');
  });

  it('sin personaje ofrece los 6 pregenerados', () => {
    const html = renderToString(<MiPersonaje campanaId="x" />);
    expect(html).toContain('Crear paso a paso');
    expect(html.match(/Dorna|Breña|Aelith|Grusha|Zarel|Tob/g)?.length).toBeGreaterThanOrEqual(6);
  });
});

describe('pantalla de juego', async () => {
  const { EstadoJuego } = await import('../src/shared/juego');
  const { Grupo } = await import('../src/client/components/Grupo');
  const { BarraAcciones } = await import('../src/client/components/BarraAcciones');
  const { Chat } = await import('../src/client/components/Chat');
  const { Conjuros, Diario, Inventario } = await import('../src/client/components/Paneles');
  const { Anfitrion } = await import('../src/client/components/Anfitrion');
  type EstadoSala = import('../src/shared/types').EstadoSala;

  const personajes = pregenerados.slice(0, 3).map((x, i) => ({ id: `p${i}`, jugadorId: `j${i}`, personaje: Personaje.parse(x.personaje) }));
  const ok = async () => ({ ok: true as const });
  const estado = (juego: object = {}): EstadoSala => ({
    campana: { id: 'c', nombre: 'Prueba', tono: 'heroico', resumen: '', anfitrionId: 'j0' },
    yo: 'j0',
    jugadores: ['Ana', 'Beto', 'Caro'].map((nombre, i) => ({ id: `j${i}`, nombre, color: '#fff', anfitrion: i === 0, ausente: false, conectado: true, listo: false })),
    personajes,
    mensajes: [
      { id: 1, tipo: 'narracion', autorId: null, autor: 'DM', texto: 'Llueve.', creado: '' },
      { id: 2, tipo: 'jugador', autorId: 'j1', autor: 'Beto', texto: 'Corro', accion: true, personaje: 'Tobi', creado: '' },
      { id: 3, tipo: 'jugador', autorId: 'j2', autor: 'Caro', texto: 'jaja', ooc: true, creado: '' },
    ],
    imagenes: [],
    fichas: {},
    juego: EstadoJuego.parse({ iniciada: true, sugerencias: ['Huir', 'Pelear', 'Hablar'], ...juego }),
    pausada: false,
    gasto: { campana: 0.01, mes: 0.2, tope: 3 },
    votacion: null,
  });
  const barra = (e: EstadoSala) =>
    renderToString(<BarraAcciones estado={e} esAnfitrion tengoPersonaje accion={ok} tirarPendiente={ok} forzar={ok} reintentar={ok} iniciar={ok} />).replace(/<!-- -->/g, '');

  it('barra de acciones: sugerencias, tirada pedida, errores y espera', () => {
    expect(barra(estado())).toContain('Huir');
    const conTirada = estado({
      tiradasPendientes: [{ id: 't1', personajeId: 'p0', jugadorId: 'j0', nombre: 'Breña', tipo: 'prueba', modo: 'normal', motivo: 'x', etiqueta: 'Tira Percepción', bono: 3, cd: 12 }],
    });
    expect(barra(conTirada)).toContain('Percepción');
    expect(barra(conTirada)).toContain('9 o más'); // +3 contra CD 12
    expect(barra(conTirada)).not.toContain('Huir'); // primero, el dado
    expect(barra(estado({ dm: 'error', error: 'error 503' }))).toContain('Reintentar');
    expect(barra(estado({ iniciada: false }))).toContain('Empezar la aventura');
    const actuoAna = estado({ acciones: [{ jugadorId: 'j0', jugador: 'Ana', personaje: 'Breña', texto: 'x' }] });
    expect(barra(actuoAna)).toContain('El DM espera a: Beto, Caro');
    expect(barra(actuoAna)).toContain('Que siga el DM');
    // A quien se desconectó no se le espera.
    const sinCaro = { ...actuoAna, jugadores: actuoAna.jugadores.map((j) => (j.id === 'j2' ? { ...j, conectado: false } : j)) };
    expect(barra(sinCaro)).toContain('El DM espera a: Beto<');
    // Ni a quien tiene a su héroe inconsciente.
    const caroCayo = { ...actuoAna, personajes: actuoAna.personajes.map((p) => (p.id === 'p2' ? { ...p, personaje: { ...p.personaje, estado: { pv: 0, pvTemp: 0, condiciones: ['inconsciente' as const], espaciosUsados: [], dadosGolpeUsados: 0, salvacionesMuerte: { exitos: 0, fallos: 0 }, recursos: {}, inspirado: false } } } : p)) };
    expect(barra(caroCayo)).toContain('El DM espera a: Beto<');
    // Siempre a la mano: las acciones rápidas, los dados y dónde escribir.
    for (const t of ['Atacar', 'Objeto', 'Hablar', 'Buscar', 'Acampar', 'Más', 'aria-label="Dados"', '¿Qué hace Breña?']) expect(barra(estado())).toContain(t);
  });

  it('sin sentido o en pausa no se ofrecen acciones: se dice qué pasa', () => {
    const conEstado = (e: object) => {
      const x = estado();
      const pj = x.personajes[0];
      return { ...x, personajes: [{ ...pj, personaje: { ...pj.personaje, estado: { pv: 5, pvTemp: 0, condiciones: [], espaciosUsados: [], dadosGolpeUsados: 0, salvacionesMuerte: { exitos: 0, fallos: 0 }, recursos: {}, inspirado: false, ...e } } }, ...x.personajes.slice(1)] };
    };
    const caida = barra(conEstado({ pv: 0, condiciones: ['inconsciente'], salvacionesMuerte: { exitos: 2, fallos: 1 } }));
    expect(caida).toContain('Tu héroe está inconsciente');
    expect(caida).toContain('Éxitos: 2 de 3');
    expect(caida).toContain('Fallos: 1 de 3');
    expect(caida).not.toContain('Atacar');
    // Fuera de combate y sin tiradas todavía, no hay nada que contar.
    expect(barra(conEstado({ pv: 0 }))).not.toContain('Éxitos');
    expect(barra(conEstado({ pv: 0 }))).toContain('el DM no lo espera');
    expect(barra(conEstado({ pv: 0, condiciones: ['inconsciente', 'estable'] }))).toContain('a salvo');
    expect(barra(conEstado({ pv: 0, condiciones: ['muerto'] }))).toContain('Tu héroe murió');
    expect(barra(conEstado({ pv: 5 }))).toContain('Atacar');
    const pausa = barra({ ...estado(), pausada: true });
    expect(pausa).toContain('Partida en pausa');
    expect(pausa).toContain('Reanudar');
    expect(pausa).not.toContain('Atacar');
    expect(pausa).toContain('Platica con la mesa…');
  });

  it('«Saltar esto» nunca se esconde: «Más» sigue a la mano aunque no haya acciones rápidas', async () => {
    const { PanelMas } = await import('../src/client/components/acciones/PanelesAccion');
    const tirada = { id: 't1', personajeId: 'p0', jugadorId: 'j0', nombre: 'Breña', tipo: 'prueba', modo: 'normal', motivo: 'x', etiqueta: 'Tira Percepción', bono: 3, cd: 12 };
    const votacion = { id: 'v', pregunta: '¿Entramos?', opciones: ['Sí', 'No'], votos: {}, autorId: 'j1', autor: 'Beto' };
    for (const e of [estado({ tiradasPendientes: [tirada] }), { ...estado(), votacion }, { ...estado(), pausada: true }]) {
      expect(barra(e)).not.toContain('Atacar');
      expect(barra(e)).toContain('aria-label="Más"');
    }
    expect(barra(estado())).not.toContain('aria-label="Más"'); // ya está entre las acciones rápidas
    expect(barra(estado({ iniciada: false }))).not.toContain('aria-label="Más"');
    const mas = (yaFuera: boolean) => renderToString(<PanelMas juego={estado().juego} yo="j0" hayVotacion={false} conPersonaje yaFuera={yaFuera} abrir={nada} />);
    expect(mas(true)).toContain('Saltar esto');
    expect(mas(true)).not.toContain('Hablar fuera del juego');
    expect(mas(false)).toContain('Hablar fuera del juego');
  });

  it('votación abierta: opciones con votos y quién falta', () => {
    const e = { ...estado(), votacion: { id: 'v', pregunta: '¿Entramos al molino?', opciones: ['Sí', 'No'], votos: { j1: 0 }, autorId: 'j0', autor: 'Ana' } };
    const html = barra(e);
    expect(html).toContain('¿Entramos al molino?');
    expect(html).toContain('Faltan por votar: Ana, Caro');
    expect(html).toContain('Cerrar y decidir');
  });

  it('el alto elfo inventor elige 3 trucos juntos (2 de clase + 1 de raza)', () => {
    const base = personajeSorpresa();
    const p = { ...base, raza: 'elfo', subraza: 'alto-elfo', clase: 'inventor', subclase: undefined, trucos: ['impacto-certero', 'ilusion-menor', 'rayo-de-escarcha'], conjuros: [], preparados: [] };
    const html = renderToString(<PasoEquipo p={p} cambiar={nada} />).replace(/<!-- -->/g, '');
    expect(html).toContain('Elegidos: 3 de 3');
    expect(html).toContain('1 extra por ser alto elfo');
  });

  it('grupo con combate, chat con narración en vivo y paneles', () => {
    const e = estado({
      monstruos: [{ id: 'm1', monstruoId: 'goblin', nombre: 'Goblin', pv: 3, pvMax: 7, ca: 15, condiciones: [] }],
      combate: { ronda: 2, turno: 1, orden: [{ id: 'p0', tipo: 'pj', nombre: 'Breña', iniciativa: 15 }, { id: 'm1', tipo: 'monstruo', nombre: 'Goblin', iniciativa: 12 }] },
      diario: [{ tipo: 'pista', texto: 'Huellas pequeñas' }],
    });
    expect(renderToString(<Grupo estado={e} />)).toContain('ronda <!-- -->2');
    const chat = renderToString(<Chat mensajes={e.mensajes} jugadores={e.jugadores} nuevosDesde={0} parcial={'El goblin cae.\nSUGERENCIAS:\n- x'} />);
    expect(chat).toContain('El goblin cae.');
    expect(chat).not.toContain('SUGERENCIAS');
    expect(chat).toContain('fuera del juego');
    expect(renderToString(<Diario juego={e.juego} />)).toContain('Huellas pequeñas');
    expect(renderToString(<Inventario p={personajes[0].personaje} />)).toContain('Cota de malla');
    expect(renderToString(<Conjuros p={Personaje.parse(pregenerados.find((x) => x.id === 'aelith')!.personaje)} />)).toContain('Proyectil mágico');
    expect(renderToString(<Anfitrion estado={e} anfitrion={ok} cerrar={() => {}} />)).toContain('Deshacer último turno');
  });
});

describe('imágenes en pantalla', async () => {
  const { Biblioteca } = await import('../src/client/components/Biblioteca');
  const { EscenarioColumna, EscenarioFranja } = await import('../src/client/components/Escenario');
  const { BandejaDados } = await import('../src/client/components/Dados');
  const { ambienteDe } = await import('../src/client/ambiente');
  const { EstadoJuego } = await import('../src/shared/juego');
  type EstadoSala = import('../src/shared/types').EstadoSala;
  const imagenes = [
    { id: 'i1', subidaPor: 'j0', tipo: 'mapa' as const, nombre: 'Mapa del molino', descripcion: 'Un molino', etiquetas: [], secreta: false, estado: 'lista' as const, ancho: 1600, alto: 900 },
    { id: 'i2', subidaPor: 'j0', tipo: 'objeto' as const, nombre: 'Daga', descripcion: '', etiquetas: [], secreta: true, estado: 'describiendo' as const, ancho: 300, alto: 300 },
  ];
  const base = (imagenId?: string): EstadoSala => ({
    campana: { id: 'c', nombre: 'X', tono: 'heroico', resumen: '', anfitrionId: 'j0' },
    yo: 'j0',
    jugadores: [{ id: 'j0', nombre: 'Ana', color: '#f00', anfitrion: true, ausente: false, conectado: true, listo: false }],
    personajes: [{ id: 'p0', jugadorId: 'j0', personaje: Personaje.parse(pregenerados[0].personaje) }],
    mensajes: [],
    imagenes,
    fichas: { i1: { p0: { x: 0.5, y: 0.5 } } },
    juego: EstadoJuego.parse({ iniciada: true, escena: { lugar: 'El molino', objetivo: '', imagenId }, monstruos: [{ id: 'm1', monstruoId: 'goblin', nombre: 'Goblin', pv: 7, pvMax: 7, ca: 15 }] }),
    pausada: false,
    gasto: { campana: 0, mes: 0, tope: 3 },
    votacion: null,
  });
  const limpio = (h: string) => h.replace(/<!-- -->/g, '');

  it('biblioteca: secretas marcadas y aviso mientras la IA describe', () => {
    const h = limpio(renderToString(<Biblioteca campanaId="c" imagenes={imagenes} yo="j0" esAnfitrion />));
    expect(h).toContain('Daga');
    expect(h.match(/ Secreta</g)).toHaveLength(1);
    expect(h).toContain('la IA la está viendo');
    expect(h).toContain('/api/imagenes/i1?mini=1');
  });

  const columna = (e: EstadoSala, amplio = false) =>
    limpio(renderToString(<EscenarioColumna estado={e} ambiente={ambienteDe(e.juego)} moverFicha={() => {}} amplio={amplio} ampliar={() => {}} enlace={null} tocarEnemigo={() => {}} />));

  it('escenario: el mapa se abre con las fichas de personajes y monstruos', () => {
    expect(columna(base('i1'))).toContain('Abrir mapa');
    const mapa = columna(base('i1'), true);
    expect(mapa).toContain('Ficha de Breña Altamira');
    expect(mapa).toContain('Ficha de Goblin');
    expect(mapa).toContain('left:50%');
    expect(mapa).toContain('Reducir');
  });

  it('escenario: la imagen de la escena, o un paisaje dibujado si no hay', () => {
    const conImagen = columna(base('i2'));
    expect(conImagen).toContain('/api/imagenes/i2');
    expect(conImagen).toContain('Ampliar');
    const sin = columna(base());
    expect(sin).toContain('El molino');
    expect(sin).toContain('<svg');
    expect(sin).not.toContain('<img');
    expect(sin).not.toContain('Ampliar');
  });

  it('escenario en el celular: el lugar, el grupo y los enemigos en una franja', () => {
    const e = base();
    const h = limpio(renderToString(<EscenarioFranja estado={e} ambiente={ambienteDe(e.juego)} moverFicha={() => {}} compacta={false} plegada={false} plegar={() => {}} abrirMenu={() => {}} tocarEnemigo={() => {}} />));
    for (const t of ['El molino', 'Breña', 'Goblin', 'Menú', 'Ocultar el escenario']) expect(h).toContain(t);
  });

  it('la bandeja tiene todos los dados, y explica que son tiros libres', () => {
    const dados = limpio(renderToString(<BandejaDados tirar={async () => ({ ok: true })} />));
    for (const d of ['d4', 'd6', 'd8', 'd10', 'd12', 'd20', 'd100']) expect(dados).toContain(`Tirar un ${d}"`);
    expect(dados).toContain('Son tiros libres');
  });
});

describe('pantallas de la Fase 5', async () => {
  const { Tutorial, Glosario } = await import('../src/client/components/Ayuda');
  const { SubirNivel } = await import('../src/client/components/SubirNivel');
  const { Inicio } = await import('../src/client/pages/Inicio');
  const limpio = (h: string) => h.replace(/<!-- -->/g, '');

  it('tutorial y glosario', () => {
    expect(limpio(renderToString(<Tutorial cerrar={() => {}} />))).toContain('Paso 1 de 5');
    const g = limpio(renderToString(<Glosario cerrar={() => {}} />));
    expect(g).toContain('Envenenado');
    expect(g).toContain('Salvación de muerte');
  });

  it('subir de nivel: muestra vida nueva, rasgos y lo que hay que elegir', () => {
    const brena = Personaje.parse({ ...pregenerados[0].personaje, xp: 2700, nivel: 3 });
    const h = limpio(renderToString(<SubirNivel campanaId="c" p={brena} cerrar={() => {}} />));
    expect(h).toContain('sube a nivel 4');
    expect(h).toContain('Mejora de característica');
    const aelith = Personaje.parse({ ...pregenerados.find((x) => x.id === 'aelith')!.personaje, xp: 300 });
    const m = limpio(renderToString(<SubirNivel campanaId="c" p={aelith} cerrar={() => {}} />));
    expect(m).toContain('Escuela de Evocación');
    expect(m).toContain('Conjuros de tu libro');
  });

  it('inicio con partida rápida', () => {
    expect(limpio(renderToString(<Inicio />))).toContain('Partida rápida');
  });
});
