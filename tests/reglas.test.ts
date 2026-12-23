import { describe, expect, it } from 'vitest';
import pregenerados from '../content/pregenerados.json';
import { MONSTRUOS } from '../src/shared/monstruos';
import { CLASES, CONJUROS, RAZAS, TRASFONDOS, armaPorId, armaduraPorId, objetoPorId, conjuroPorId } from '../src/shared/contenido';
import {
  Personaje,
  acomodar,
  bonoCompetencia,
  calcular,
  costoCompra,
  modificador,
  prepararPersonaje,
  validarPersonaje,
  type PersonajeEntrada,
} from '../src/shared/personaje';

const base: PersonajeEntrada = {
  nombre: 'Prueba',
  raza: 'humano',
  clase: 'guerrero',
  trasfondo: 'soldado',
  metodo: 'estandar',
  base: { fue: 15, des: 13, con: 14, int: 8, sab: 12, car: 10 },
};
const pj = (x: Partial<PersonajeEntrada> = {}) => Personaje.parse({ ...base, ...x });

describe('modificadores y competencia', () => {
  it('modificador = (puntuación − 10) / 2 redondeado hacia abajo', () => {
    expect([1, 3, 8, 9, 10, 11, 12, 15, 18, 20].map(modificador)).toEqual([-5, -4, -1, -1, 0, 0, 1, 2, 4, 5]);
  });
  it('competencia +2 hasta nivel 4 y +3 en nivel 5', () => {
    expect([1, 2, 3, 4, 5].map(bonoCompetencia)).toEqual([2, 2, 2, 2, 3]);
  });
  it('aplica bonos de raza, subraza y elegidos con tope 20', () => {
    const h = calcular(pj());
    expect(h.puntuaciones).toEqual({ fue: 16, des: 14, con: 15, int: 9, sab: 13, car: 11 });
    const enano = calcular(pj({ raza: 'enano', subraza: 'enano-de-las-colinas' }));
    expect(enano.puntuaciones.con).toBe(16);
    expect(enano.puntuaciones.sab).toBe(13);
    const semi = calcular(pj({ raza: 'semielfo', bonosElegidos: ['fue', 'con'] }));
    expect(semi.puntuaciones).toMatchObject({ fue: 16, con: 15, car: 12 });
    const tope = calcular(pj({ metodo: 'tirada', base: { fue: 18, des: 10, con: 10, int: 10, sab: 10, car: 10 }, raza: 'semiorco' }));
    expect(tope.puntuaciones.fue).toBe(20);
  });
  it('compra por puntos y "acomódalos por mí"', () => {
    expect(costoCompra({ fue: 15, des: 15, con: 15, int: 8, sab: 8, car: 8 })).toBe(27);
    expect(costoCompra({ fue: 16, des: 8, con: 8, int: 8, sab: 8, car: 8 })).toBeNull();
    expect(acomodar([15, 14, 13, 12, 10, 8], ['des', 'con', 'sab', 'int', 'car', 'fue'])).toEqual({
      des: 15, con: 14, sab: 13, int: 12, car: 10, fue: 8,
    });
  });
});

describe('clase de armadura', () => {
  const equipo = (...ids: string[]) => ids.map((id) => ({ id, nombre: id, cantidad: 1, equipado: true }));
  it('sin armadura: 10 + Des', () => {
    expect(calcular(pj()).ca).toBe(12);
  });
  it('armadura ligera suma toda la Des; media hasta +2; pesada nada', () => {
    const agil = { metodo: 'tirada' as const, base: { fue: 10, des: 17, con: 10, int: 10, sab: 10, car: 10 } };
    expect(calcular(pj({ ...agil, equipo: equipo('cuero') })).ca).toBe(11 + 4);
    expect(calcular(pj({ ...agil, equipo: equipo('cota-de-escamas') })).ca).toBe(14 + 2);
    expect(calcular(pj({ ...agil, equipo: equipo('cota-de-malla') })).ca).toBe(16);
  });
  it('escudo +2 y estilo Defensa +1 con armadura', () => {
    expect(calcular(pj({ equipo: equipo('cota-de-malla', 'escudo'), estiloCombate: 'defensa' })).ca).toBe(19);
    expect(calcular(pj({ equipo: equipo('escudo'), estiloCombate: 'defensa' })).ca).toBe(14);
  });
  it('defensa sin armadura de bárbaro, monje y hechicero dracónico', () => {
    const b = { fue: 15, des: 14, con: 14, int: 8, sab: 12, car: 10 };
    expect(calcular(pj({ clase: 'barbaro', metodo: 'tirada', base: b })).ca).toBe(10 + 2 + 2); // humano: des 15 → +2, con 15 → +2
    expect(calcular(pj({ clase: 'monje', metodo: 'tirada', base: { ...b, sab: 15 } })).ca).toBe(10 + 2 + 3);
    expect(calcular(pj({ clase: 'monje', metodo: 'tirada', base: { ...b, sab: 15 }, equipo: equipo('escudo') })).ca).toBe(10 + 2 + 2);
    expect(calcular(pj({ clase: 'hechicero', metodo: 'tirada', base: b })).ca).toBe(13 + 2);
  });
  it('los objetos no equipados no cuentan', () => {
    expect(calcular(pj({ equipo: [{ id: 'cota-de-malla', nombre: 'Cota', cantidad: 1 }] })).ca).toBe(12);
  });
});

describe('puntos de golpe', () => {
  it('nivel 1 = dado máximo + Con', () => {
    expect(calcular(pj()).pvMax).toBe(10 + 2);
    expect(calcular(pj({ clase: 'mago' })).pvMax).toBe(6 + 2);
  });
  it('niveles siguientes usan la media (d10 → 6) + Con', () => {
    expect(calcular(pj({ nivel: 3 })).pvMax).toBe(12 + 2 * (6 + 2));
  });
  it('enano de las colinas y hechicero dracónico suman 1 por nivel', () => {
    expect(calcular(pj({ raza: 'enano', subraza: 'enano-de-las-colinas', nivel: 2 })).pvMax).toBe(10 + 3 + 1 + (6 + 3 + 1));
    expect(calcular(pj({ clase: 'hechicero', nivel: 2 })).pvMax).toBe(6 + 2 + 1 + (4 + 2 + 1));
  });
  it('nunca menos de 1 por nivel', () => {
    const debil = pj({ clase: 'mago', metodo: 'tirada', base: { fue: 3, des: 3, con: 3, int: 3, sab: 3, car: 3 }, raza: 'elfo', subraza: 'alto-elfo', nivel: 2 });
    expect(calcular(debil).pvMax).toBe(2 + 1);
  });
  it('el personaje nuevo empieza con la vida llena', () => {
    expect(prepararPersonaje(pj()).estado?.pv).toBe(12);
  });
});

describe('salvaciones, habilidades y ataques', () => {
  it('suma competencia solo en las salvaciones de la clase', () => {
    const h = calcular(pj());
    expect(h.salvaciones.fue).toEqual({ bono: 3 + 2, competente: true });
    expect(h.salvaciones.des).toEqual({ bono: 2, competente: false });
  });
  it('habilidades: trasfondo + elegidas, pericia dobla', () => {
    const h = calcular(pj({ clase: 'picaro', habilidades: ['sigilo'], pericias: ['sigilo'] }));
    expect(h.habilidades.atletismo.competente).toBe(true); // soldado
    expect(h.habilidades.sigilo.bono).toBe(2 + 4);
    expect(h.percepcionPasiva).toBe(10 + 1);
  });
  it('ataque con arma: sutil usa el mejor de Fue/Des, distancia usa Des', () => {
    const h = calcular(pj({ clase: 'picaro', metodo: 'tirada', base: { fue: 8, des: 16, con: 10, int: 10, sab: 10, car: 10 }, equipo: [{ id: 'estoque', nombre: 'Estoque', cantidad: 1 }, { id: 'arco-corto', nombre: 'Arco', cantidad: 1 }] }));
    const estoque = h.ataques.find((a) => a.id === 'estoque')!;
    expect(estoque).toMatchObject({ bono: 3 + 2, dano: '1d8+3', competente: true });
    expect(h.ataques.find((a) => a.id === 'arco-corto')).toMatchObject({ bono: 5, dano: '1d6+3' });
  });
  it('magia: CD 8 + competencia + modificador, y espacios por nivel', () => {
    const mago = calcular(Personaje.parse((pregenerados as { id: string; personaje: unknown }[]).find((x) => x.id === 'aelith')!.personaje));
    expect(mago.magia).toMatchObject({ caracteristica: 'int', cd: 8 + 2 + 3, ataque: 5, espacios: [2], trucos: 3, libro: 6, preparables: 4 });
    expect(calcular(pj({ clase: 'paladin' })).magia).toBeUndefined();
    expect(calcular(pj({ clase: 'paladin', nivel: 2 })).magia?.espacios).toEqual([2]);
  });
});

describe('validación', () => {
  it('los 6 pregenerados son válidos', () => {
    expect(pregenerados).toHaveLength(6);
    for (const { id, personaje } of pregenerados as { id: string; personaje: unknown }[]) {
      expect([id, validarPersonaje(Personaje.parse(personaje))]).toEqual([id, []]);
    }
  });
  it('rechaza trampas comunes', () => {
    expect(validarPersonaje(pj({ base: { fue: 15, des: 15, con: 14, int: 8, sab: 12, car: 10 } }))).toContain('Con valores estándar debes usar 15, 14, 13, 12, 10 y 8');
    expect(validarPersonaje(pj({ metodo: 'compra', base: { fue: 15, des: 15, con: 15, int: 10, sab: 8, car: 8 } }))[0]).toMatch(/Gastaste 29/);
    expect(validarPersonaje(pj({ habilidades: ['sigilo', 'percepcion'] }))).toContain('Elegiste habilidades que tu clase no ofrece');
    expect(validarPersonaje(pj({ habilidades: ['percepcion', 'historia', 'perspicacia'] }))).toContain('Solo puedes elegir 2 habilidades');
    expect(validarPersonaje(pj({ trucos: ['luz'] }))).toContain('Solo puedes conocer 0 trucos');
    expect(validarPersonaje(pj({ clase: 'mago', conjuros: ['bola-de-fuego'] }))).toContain('Hay conjuros que no son de tu lista o de un nivel que aún no alcanzas');
    expect(validarPersonaje(pj({ raza: 'elfo' }))).toContain('Elige una subraza');
    expect(validarPersonaje(pj({ raza: 'draconido' }))).toContain('Elige un linaje dracónico');
  });
});

describe('contenido', () => {
  it('tiene el alcance pedido', () => {
    expect(RAZAS).toHaveLength(9);
    expect(CLASES).toHaveLength(13); // 12 del SRD + el inventor (original)
    expect(TRASFONDOS).toHaveLength(6);
    expect(MONSTRUOS.length).toBeGreaterThanOrEqual(30);
    expect(Math.max(...CONJUROS.map((c) => c.nivel))).toBe(3);
  });
  it('todas las referencias del contenido existen', () => {
    const existe = (id: string) => armaPorId.has(id) || armaduraPorId.has(id) || objetoPorId.has(id);
    for (const c of CLASES) for (const e of c.equipo) expect([c.id, e.id, existe(e.id)]).toEqual([c.id, e.id, true]);
    for (const t of TRASFONDOS) for (const e of t.equipo) expect([t.id, e.id, existe(e.id)]).toEqual([t.id, e.id, true]);
    for (const c of CLASES) for (const s of [...(c.conjuros?.siempre ?? []).flatMap((x) => x.conjuros), ...(c.conjuros?.listaExtra ?? [])]) expect([c.id, s, conjuroPorId.has(s)]).toEqual([c.id, s, true]);
    for (const r of RAZAS) for (const t of r.trucos ?? []) expect(conjuroPorId.has(t)).toBe(true);
    for (const m of MONSTRUOS) {
      expect(m.ca).toBeGreaterThan(0);
      expect(m.pv).toBeGreaterThan(0);
      expect(m.caracteristicas).toBeTruthy();
      expect(m.acciones.length).toBeGreaterThan(0);
    }
  });
});

describe('inventor (clase original)', () => {
  it('es mitad lanzador de Inteligencia desde nivel 1 y tiene artilugios', async () => {
    const { recursosMaximos } = await import('../src/shared/personaje');
    const inv = pj({ clase: 'inventor', base: { fue: 8, des: 14, con: 13, int: 15, sab: 12, car: 10 } });
    const h = calcular(inv);
    expect(h.magia).toMatchObject({ caracteristica: 'int', espacios: [2], trucos: 2, preparables: 3 }); // humano: Int 16 (+3)
    expect(h.pvMax).toBe(8 + 2);
    expect(recursosMaximos(inv)).toMatchObject({ 'espacio-1': 2, artilugios: 4 });
    expect(validarPersonaje(pj({ clase: 'inventor', habilidades: ['conocimiento-arcano', 'investigacion'], trucos: ['luz', 'mano-de-mago'] }))).toEqual([]);
    expect(calcular(pj({ clase: 'inventor', nivel: 3 })).rasgos.some((r) => r.nombre === 'Guantelete de engranes')).toBe(true);
  });
});
