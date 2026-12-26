import { z } from 'zod';
import {
  ARMAS,
  CARS,
  CONJUROS,
  HABILIDADES,
  armaPorId,
  armaduraPorId,
  clasePorId,
  conjuroPorId,
  habilidadPorId,
  nombreObjeto,
  razaPorId,
  trasfondoPorId,
  type Arma,
  type Car,
  type Clase,
  type Rasgo,
} from './contenido';

/* ---------- Esquema (lo que se guarda) ---------- */

const CarZ = z.enum(['fue', 'des', 'con', 'int', 'sab', 'car']);
const Puntuacion = z.number().int().min(1).max(30);
export const Puntuaciones = z.object({ fue: Puntuacion, des: Puntuacion, con: Puntuacion, int: Puntuacion, sab: Puntuacion, car: Puntuacion });
export type Puntuaciones = z.infer<typeof Puntuaciones>;

export const ObjetoInventario = z.object({
  id: z.string().min(1).max(60),
  nombre: z.string().trim().min(1).max(60),
  cantidad: z.number().int().min(0).max(9999),
  equipado: z.boolean().optional(),
  descripcion: z.string().max(300).optional(),
  imagen: z.string().max(40).optional(),
});
export type ObjetoInventario = z.infer<typeof ObjetoInventario>;

const Texto = (max: number) => z.string().trim().max(max).default('');

export const EstadoPersonaje = z.object({
  pv: z.number().int().min(0).max(999),
  pvTemp: z.number().int().min(0).max(999).default(0),
  condiciones: z.array(z.string().max(30)).max(20).default([]),
  espaciosUsados: z.array(z.number().int().min(0).max(9)).max(9).default([]),
  dadosGolpeUsados: z.number().int().min(0).max(20).default(0),
  salvacionesMuerte: z.object({ exitos: z.number().int().min(0).max(3), fallos: z.number().int().min(0).max(3) }).default({ exitos: 0, fallos: 0 }),
  recursos: z.record(z.string().max(30), z.number().int().min(0).max(99)).default({}),
  /** ✨ Inspiración que da el DM por una buena idea: se gasta para tirar con ventaja. */
  inspirado: z.boolean().default(false),
  /** Conjuro que mantiene con concentración (si le pegan, tira para no perderlo). */
  concentracion: z.string().max(60).optional(),
});
export type EstadoPersonaje = z.infer<typeof EstadoPersonaje>;

export const Personaje = z.object({
  version: z.literal(1).default(1),
  nombre: z.string().trim().min(1, 'Ponle nombre a tu personaje').max(40),
  raza: z.string().max(30),
  subraza: z.string().max(30).optional(),
  linaje: z.string().max(20).optional(),
  ancestro: z.string().max(20).optional(),
  clase: z.string().max(30),
  nivel: z.number().int().min(1).max(5).default(1),
  xp: z.number().int().min(0).max(1_000_000).default(0),
  trasfondo: z.string().max(30),
  metodo: z.enum(['estandar', 'tirada', 'compra']),
  base: Puntuaciones,
  bonosElegidos: z.array(CarZ).max(2).default([]),
  mejoras: z.array(CarZ).max(8).default([]),
  habilidades: z.array(z.string().max(30)).max(10).default([]),
  pericias: z.array(z.string().max(30)).max(4).default([]),
  idiomas: z.array(z.string().trim().max(30)).max(4).default([]),
  estiloCombate: z.enum(['defensa', 'duelo', 'tiro-con-arco', 'armas-a-dos-manos', 'proteccion', 'dos-armas']).optional(),
  trucos: z.array(z.string().max(60)).max(8).default([]),
  conjuros: z.array(z.string().max(60)).max(20).default([]),
  preparados: z.array(z.string().max(60)).max(20).default([]),
  equipo: z.array(ObjetoInventario).max(60).default([]),
  oro: z.number().int().min(0).max(1_000_000).default(0),
  identidad: z
    .object({
      personalidad: Texto(300),
      ideal: Texto(300),
      vinculo: Texto(300),
      defecto: Texto(300),
      historia: Texto(1500),
      imagen: z.string().max(300).optional(),
    })
    .default({ personalidad: '', ideal: '', vinculo: '', defecto: '', historia: '' }),
  estado: EstadoPersonaje.optional(),
});
export type Personaje = z.infer<typeof Personaje>;
export type PersonajeEntrada = z.input<typeof Personaje>;

/* ---------- Reglas básicas ---------- */

export const modificador = (p: number) => Math.floor((p - 10) / 2);
export const bonoCompetencia = (nivel: number) => 2 + Math.floor((nivel - 1) / 4);
export const conSigno = (n: number) => (n >= 0 ? `+${n}` : `−${Math.abs(n)}`);

export const VALORES_ESTANDAR = [15, 14, 13, 12, 10, 8];
export const COSTO_COMPRA: Record<number, number> = { 8: 0, 9: 1, 10: 2, 11: 3, 12: 4, 13: 5, 14: 7, 15: 9 };
export const PUNTOS_COMPRA = 27;
export const XP_POR_NIVEL = [0, 300, 900, 2700, 6500];

export function costoCompra(base: Puntuaciones): number | null {
  let total = 0;
  for (const c of CARS) {
    const costo = COSTO_COMPRA[base[c]];
    if (costo === undefined) return null;
    total += costo;
  }
  return total;
}

/** Reparte valores según la prioridad de la clase ("Acomódalos por mí"). */
export function acomodar(valores: number[], prioridad: Car[]): Puntuaciones {
  const orden = [...valores].sort((a, b) => b - a);
  return Object.fromEntries(prioridad.map((c, i) => [c, orden[i]])) as Puntuaciones;
}

/** Media de un dado de golpe por nivel tras el primero (redondeo de las reglas: d8 → 5). */
const mediaDado = (d: number) => d / 2 + 1;

/* ---------- Hoja calculada ---------- */

export interface Ataque {
  id: string;
  nombre: string;
  bono: number;
  dano: string;
  tipoDano: string;
  alcance: string;
  competente: boolean;
}

export interface Hoja {
  puntuaciones: Puntuaciones;
  mods: Puntuaciones;
  competencia: number;
  pvMax: number;
  ca: number;
  caDetalle: string;
  iniciativa: number;
  velocidad: number;
  salvaciones: Record<Car, { bono: number; competente: boolean }>;
  habilidades: Record<string, { bono: number; competente: boolean; pericia: boolean }>;
  percepcionPasiva: number;
  ataques: Ataque[];
  dadoGolpe: number;
  magia?: {
    caracteristica: Car;
    cd: number;
    ataque: number;
    espacios: number[];
    trucos: number;
    conocidos?: number;
    preparables?: number;
    libro?: number;
    nivelMax: number;
    siempre: string[];
  };
  rasgos: (Rasgo & { origen: string })[];
  competencias: { armaduras: string[]; armas: string[]; herramientas: string[]; idiomas: string[] };
  habilidadesFijas: string[];
}

export function puntuacionesFinales(p: Personaje): Puntuaciones {
  const raza = razaPorId.get(p.raza);
  const sub = raza?.subrazas?.find((s) => s.id === p.subraza);
  const r = { ...p.base };
  for (const c of CARS) r[c] += (raza?.bonos[c] ?? 0) + (sub?.bonos[c] ?? 0);
  for (const c of p.bonosElegidos) r[c] += raza?.bonosElegibles?.valor ?? 0;
  for (const c of p.mejoras) r[c] += 1;
  for (const c of CARS) r[c] = Math.min(20, r[c]);
  return r;
}

/** Habilidades que se obtienen sin elegir (raza, subraza y trasfondo). */
export function habilidadesFijas(p: Pick<Personaje, 'raza' | 'subraza' | 'trasfondo'>): string[] {
  const raza = razaPorId.get(p.raza);
  const sub = raza?.subrazas?.find((s) => s.id === p.subraza);
  return [...new Set([...(raza?.competencias.habilidades ?? []), ...(sub?.competencias?.habilidades ?? []), ...(trasfondoPorId.get(p.trasfondo)?.habilidades ?? [])])];
}

export function competenteConArma(clase: Clase | undefined, armasRaza: string[], arma: Arma): boolean {
  if (!clase) return false;
  return clase.armas.includes(arma.categoria) || clase.armas.includes(arma.id) || armasRaza.includes(arma.id);
}

function esArmaDeMonje(a: Arma) {
  return a.id === 'espada-corta' || (a.categoria === 'sencilla' && a.tipo === 'cuerpo' && !a.propiedades.includes('dos-manos') && !a.propiedades.includes('pesada'));
}

export function calcular(p: Personaje): Hoja {
  const raza = razaPorId.get(p.raza);
  const sub = raza?.subrazas?.find((s) => s.id === p.subraza);
  const clase = clasePorId.get(p.clase);
  const trasfondo = trasfondoPorId.get(p.trasfondo);
  const nivel = p.nivel;
  const puntuaciones = puntuacionesFinales(p);
  const mods = Object.fromEntries(CARS.map((c) => [c, modificador(puntuaciones[c])])) as Puntuaciones;
  const comp = bonoCompetencia(nivel);
  const conSubclase = clase && nivel >= clase.subclase.nivel;

  // Vida
  const d = clase?.dadoGolpe ?? 8;
  const extraNivel = (sub?.pvPorNivel ?? 0) + (clase?.pvExtraPorNivel ?? 0);
  let pvMax = Math.max(1, d + mods.con) + extraNivel;
  for (let n = 2; n <= nivel; n++) pvMax += Math.max(1, mediaDado(d) + mods.con) + extraNivel;

  // Armadura
  const equipados = p.equipo.filter((o) => o.equipado);
  const armadura = equipados.map((o) => armaduraPorId.get(o.id)).find((a) => a && a.tipo !== 'escudo');
  const escudo = equipados.some((o) => armaduraPorId.get(o.id)?.tipo === 'escudo');
  let ca: number;
  let caDetalle: string;
  if (armadura) {
    const des = armadura.maxDes === null ? mods.des : Math.min(mods.des, armadura.maxDes);
    ca = armadura.ca + des;
    caDetalle = `${armadura.nombre} ${armadura.ca}${des ? ` ${conSigno(des)} Des` : ''}`;
    if (p.estiloCombate === 'defensa') {
      ca += 1;
      caDetalle += ' +1 estilo Defensa';
    }
  } else {
    const opciones: [number, string][] = [[10 + mods.des, `10 ${conSigno(mods.des)} Des`]];
    if (clase?.defensaSinArmadura === 'con') opciones.push([10 + mods.des + mods.con, `10 ${conSigno(mods.des)} Des ${conSigno(mods.con)} Con`]);
    if (clase?.defensaSinArmadura === 'sab' && !escudo) opciones.push([10 + mods.des + mods.sab, `10 ${conSigno(mods.des)} Des ${conSigno(mods.sab)} Sab`]);
    if (clase?.defensaSinArmadura === 'draconica' && conSubclase) opciones.push([13 + mods.des, `13 ${conSigno(mods.des)} Des (resiliencia dracónica)`]);
    [ca, caDetalle] = opciones.sort((a, b) => b[0] - a[0])[0];
  }
  if (escudo) {
    ca += 2;
    caDetalle += ' +2 escudo';
  }

  // Velocidad
  let velocidad = raza?.velocidad ?? 9;
  if (armadura?.fuerza && puntuaciones.fue < armadura.fuerza && p.raza !== 'enano') velocidad -= 3;
  if (p.clase === 'barbaro' && nivel >= 5 && armadura?.tipo !== 'pesada') velocidad += 3;
  if (p.clase === 'monje' && nivel >= 2 && !armadura && !escudo) velocidad += 3;

  // Salvaciones y habilidades
  const salvaciones = Object.fromEntries(
    CARS.map((c) => {
      const competente = !!clase?.salvaciones.includes(c);
      return [c, { bono: mods[c] + (competente ? comp : 0), competente }];
    }),
  ) as Hoja['salvaciones'];
  const fijas = habilidadesFijas(p);
  const competentes = new Set([...fijas, ...p.habilidades]);
  const aprendiz = p.clase === 'bardo' && nivel >= 2;
  const habilidades = Object.fromEntries(
    HABILIDADES.map((h) => {
      const competente = competentes.has(h.id);
      const pericia = competente && p.pericias.includes(h.id);
      const extra = pericia ? comp * 2 : competente ? comp : aprendiz ? Math.floor(comp / 2) : 0;
      return [h.id, { bono: mods[h.caracteristica] + extra, competente, pericia }];
    }),
  );

  // Ataques
  const armasRaza = [...(raza?.competencias.armas ?? []), ...(sub?.competencias?.armas ?? [])];
  const ataques: Ataque[] = [];
  for (const o of p.equipo) {
    const a = armaPorId.get(o.id);
    if (!a || ataques.some((x) => x.id === a.id)) continue;
    let car: Car = a.tipo === 'distancia' ? 'des' : 'fue';
    if (a.propiedades.includes('sutil') || (p.clase === 'monje' && esArmaDeMonje(a))) car = mods.des > mods.fue ? 'des' : 'fue';
    const competente = competenteConArma(clase, armasRaza, a);
    let bono = mods[car] + (competente ? comp : 0);
    if (p.estiloCombate === 'tiro-con-arco' && a.tipo === 'distancia') bono += 2;
    let extra = mods[car];
    if (p.estiloCombate === 'duelo' && a.tipo === 'cuerpo' && !a.propiedades.includes('dos-manos')) extra += 2;
    let dado = a.dano;
    if (p.clase === 'monje' && esArmaDeMonje(a) && clase?.artesMarciales) {
      const am = clase.artesMarciales[nivel - 1];
      if (Number(am.split('d')[1]) > Number(dado.split('d')[1] ?? 0)) dado = am;
    }
    ataques.push({
      id: a.id,
      nombre: a.nombre,
      bono,
      dano: dado === '0' ? '—' : `${dado}${extra ? (extra > 0 ? `+${extra}` : `${extra}`) : ''}`,
      tipoDano: a.tipoDano,
      alcance: a.alcance ?? (a.propiedades.includes('gran-alcance') ? 'cuerpo a cuerpo (3 m)' : 'cuerpo a cuerpo'),
      competente,
    });
  }
  if (p.clase === 'monje' && clase?.artesMarciales) {
    const car: Car = mods.des > mods.fue ? 'des' : 'fue';
    ataques.unshift({ id: 'sin-armas', nombre: 'Golpe sin armas', bono: mods[car] + comp, dano: `${clase.artesMarciales[nivel - 1]}${mods[car] ? conSigno(mods[car]).replace('−', '-') : ''}`, tipoDano: 'contundente', alcance: 'cuerpo a cuerpo', competente: true });
  }

  // Magia
  let magia: Hoja['magia'];
  const cc = clase?.conjuros;
  if (cc && nivel >= cc.desdeNivel) {
    const m = mods[cc.caracteristica];
    const espacios = cc.espacios[nivel - 1];
    const nivelMax = espacios.reduce((max, n, i) => (n > 0 ? i + 1 : max), 0);
    magia = {
      caracteristica: cc.caracteristica,
      cd: 8 + comp + m,
      ataque: comp + m,
      espacios,
      trucos: cc.trucos[nivel - 1] + (p.clase === 'druida' && conSubclase ? 1 : 0),
      nivelMax,
      siempre: (cc.siempre ?? []).filter((s) => s.nivel <= nivel).flatMap((s) => s.conjuros),
      ...(cc.conocidos ? { conocidos: cc.conocidos[nivel - 1] } : {}),
      ...(cc.libro ? { libro: cc.libro[nivel - 1] } : {}),
      ...(cc.tipo === 'preparados' || cc.tipo === 'libro'
        ? { preparables: Math.max(1, m + (cc.mitadNivel ? Math.floor(nivel / 2) : nivel)) }
        : {}),
    };
  }

  // Rasgos
  const rasgos: Hoja['rasgos'] = [
    ...(raza?.rasgos ?? []).map((r) => ({ ...r, origen: raza!.nombre })),
    ...(sub?.rasgos ?? []).map((r) => ({ ...r, origen: sub!.nombre })),
    ...(clase?.rasgos ?? []).filter((r) => (r.nivel ?? 1) <= nivel).map((r) => ({ ...r, origen: clase!.nombre })),
    ...(conSubclase ? clase!.subclase.rasgos.filter((r) => (r.nivel ?? 1) <= nivel).map((r) => ({ ...r, origen: clase!.subclase.nombre })) : []),
    ...(trasfondo ? [{ ...trasfondo.rasgo, origen: trasfondo.nombre }] : []),
  ];

  const armaduras = [...(clase?.armaduras ?? []), ...(conSubclase ? (clase!.subclase.armaduras ?? []) : [])];
  const nombresArmas = [...(clase?.armas ?? []), ...armasRaza].map((a) =>
    a === 'sencilla' ? 'armas sencillas' : a === 'marcial' ? 'armas marciales' : (nombreObjeto(a) ?? a).toLowerCase(),
  );

  return {
    puntuaciones,
    mods,
    competencia: comp,
    pvMax,
    ca,
    caDetalle,
    iniciativa: mods.des,
    velocidad,
    salvaciones,
    habilidades,
    percepcionPasiva: 10 + habilidades.percepcion.bono,
    ataques,
    dadoGolpe: d,
    magia,
    rasgos,
    competencias: {
      armaduras: armaduras.map((a) => (a === 'escudo' ? 'escudos' : `armaduras ${a}s`)),
      armas: [...new Set(nombresArmas)],
      herramientas: [...(clase?.herramientas ?? []), ...(sub?.competencias?.herramientas ?? []), ...(trasfondo?.herramientas ?? [])],
      idiomas: [...(raza?.idiomas ?? []), ...p.idiomas],
    },
    habilidadesFijas: fijas,
  };
}

/* ---------- Opciones válidas ---------- */

export function opcionesHabilidades(p: Pick<Personaje, 'clase'>): string[] {
  const c = clasePorId.get(p.clase);
  if (!c) return [];
  return c.habilidades.de === 'todas' ? HABILIDADES.map((h) => h.id) : c.habilidades.de;
}

/** Cuántas habilidades elige el jugador: las de su clase + las que da la raza (semielfo). */
export function habilidadesAElegir(p: Pick<Personaje, 'clase' | 'raza' | 'nivel'>): number {
  return (clasePorId.get(p.clase)?.habilidades.elige ?? 0) + habilidadesLibres(p);
}

/** Habilidades a elegir de cualquier lista: semielfo (2) y bardo del Colegio del Conocimiento (3, en nivel 3). */
export function habilidadesLibres(p: Pick<Personaje, 'clase' | 'raza' | 'nivel'>): number {
  return (razaPorId.get(p.raza)?.habilidadesElegibles ?? 0) + (p.clase === 'bardo' && (p.nivel ?? 1) >= 3 ? 3 : 0);
}

export const nivelPorXp = (xp: number) => XP_POR_NIVEL.filter((x) => xp >= x).length;

/** Ya juntó la experiencia para el siguiente nivel (el juego llega a nivel 5). */
export const puedeSubir = (p: Pick<Personaje, 'nivel' | 'xp'>) => p.nivel < 5 && nivelPorXp(p.xp) > p.nivel;

/** Puntos de mejora de característica disponibles (nivel 4: +2 a una o +1 a dos). */
export const mejorasDisponibles = (nivel: number) => (nivel >= 4 ? 2 : 0);

/** Nivel en que cada clase elige estilo de combate. */
export const NIVEL_ESTILO: Record<string, number> = { guerrero: 1, paladin: 2, explorador: 2 };

export function idiomasAElegir(p: Pick<Personaje, 'raza' | 'subraza' | 'trasfondo'>): number {
  const raza = razaPorId.get(p.raza);
  const sub = raza?.subrazas?.find((s) => s.id === p.subraza);
  return (raza?.idiomasExtra ?? 0) + (sub?.idiomasExtra ?? 0) + (trasfondoPorId.get(p.trasfondo)?.idiomasExtra ?? 0);
}

/** Conjuros que la clase puede aprender hasta cierto nivel de conjuro. */
export function conjurosDisponibles(claseId: string, nivelConjuro: number) {
  const c = clasePorId.get(claseId)?.conjuros;
  if (!c) return [];
  return CONJUROS.filter((s) => s.nivel === nivelConjuro && (s.clases.includes(c.lista) || c.listaExtra?.includes(s.id)));
}

/** Trucos que da la raza (alto elfo elige de mago; tiefling conoce taumaturgia). */
export function trucosDeRaza(p: Pick<Personaje, 'raza' | 'subraza'>) {
  const raza = razaPorId.get(p.raza);
  const sub = raza?.subrazas?.find((s) => s.id === p.subraza);
  return { fijos: raza?.trucos ?? [], elegibleDe: sub?.trucoDe };
}

/**
 * ¿El truco extra de la raza sale de la misma lista que los de la clase? (alto elfo mago o inventor).
 * Entonces no se puede saber cuál es «el de raza»: se eligen todos juntos, con uno más de límite.
 */
export function trucoDeRazaEnListaDeClase(p: Pick<Personaje, 'raza' | 'subraza' | 'clase'>) {
  const { elegibleDe } = trucosDeRaza(p);
  return !!elegibleDe && clasePorId.get(p.clase)?.conjuros?.lista === elegibleDe;
}

/** Cantidad de conjuros (no trucos) que el jugador elige en la creación/edición. */
export function conjurosAElegir(p: Personaje): number {
  const m = calcular(p).magia;
  if (!m) return 0;
  return m.conocidos ?? m.libro ?? m.preparables ?? 0;
}

/* ---------- Validación ---------- */

export function validarPersonaje(p: Personaje): string[] {
  const e: string[] = [];
  const raza = razaPorId.get(p.raza);
  const clase = clasePorId.get(p.clase);
  if (!raza) e.push('Raza desconocida');
  if (!clase) e.push('Clase desconocida');
  if (!trasfondoPorId.get(p.trasfondo)) e.push('Trasfondo desconocido');
  if (!raza || !clase) return e;

  if (raza.subrazas?.length && !raza.subrazas.some((s) => s.id === p.subraza)) e.push('Elige una subraza');
  if (!raza.subrazas?.length && p.subraza) e.push('Esta raza no tiene subrazas');
  if (raza.linajes && !raza.linajes.some((l) => l.id === p.linaje)) e.push('Elige un linaje dracónico');

  // Características
  const valores = CARS.map((c) => p.base[c]);
  if (p.metodo === 'estandar' && [...valores].sort((a, b) => a - b).join() !== [...VALORES_ESTANDAR].sort((a, b) => a - b).join())
    e.push('Con valores estándar debes usar 15, 14, 13, 12, 10 y 8');
  if (p.metodo === 'compra') {
    const costo = costoCompra(p.base);
    if (costo === null) e.push('En compra por puntos cada característica va de 8 a 15');
    else if (costo > PUNTOS_COMPRA) e.push(`Gastaste ${costo} de ${PUNTOS_COMPRA} puntos`);
  }
  if (p.metodo === 'tirada' && valores.some((v) => v < 3 || v > 18)) e.push('Las tiradas van de 3 a 18');

  const eleg = raza.bonosElegibles;
  if (eleg) {
    if (p.bonosElegidos.length > eleg.cantidad) e.push(`Solo puedes elegir ${eleg.cantidad} características extra`);
    if (new Set(p.bonosElegidos).size !== p.bonosElegidos.length) e.push('Las características extra deben ser distintas');
    if (p.bonosElegidos.some((c) => eleg.excluye.includes(c))) e.push('Esa característica ya recibe bono de tu raza');
  } else if (p.bonosElegidos.length) e.push('Tu raza no da bonos a elegir');

  // Habilidades
  const fijas = habilidadesFijas(p);
  const opcionesClase = opcionesHabilidades(p);
  const elegidas = p.habilidades.filter((h) => !fijas.includes(h));
  if (elegidas.some((h) => !habilidadPorId.has(h))) e.push('Habilidad desconocida');
  if (new Set(p.habilidades).size !== p.habilidades.length) e.push('Habilidad repetida');
  if (elegidas.length > habilidadesAElegir(p)) e.push(`Solo puedes elegir ${habilidadesAElegir(p)} habilidades`);
  const deClase = elegidas.filter((h) => opcionesClase.includes(h));
  const extraRaza = habilidadesLibres(p);
  if (elegidas.length - Math.min(deClase.length, clase.habilidades.elige) > extraRaza) e.push('Elegiste habilidades que tu clase no ofrece');
  if (p.mejoras.length > mejorasDisponibles(p.nivel)) e.push(`Solo tienes ${mejorasDisponibles(p.nivel)} puntos de mejora de característica`);
  if (p.estiloCombate && !(NIVEL_ESTILO[p.clase] && p.nivel >= NIVEL_ESTILO[p.clase])) e.push('Tu clase aún no tiene estilo de combate');
  const maxPericias = (clase.pericia ?? 0) + (p.clase === 'bardo' && p.nivel >= 3 ? 2 : 0);
  if (p.pericias.length > maxPericias) e.push(`Solo puedes tener ${maxPericias} pericias`);
  const competentes = new Set([...fijas, ...p.habilidades]);
  if (p.pericias.some((h) => !competentes.has(h))) e.push('La pericia solo va en habilidades en las que eres competente');
  if (p.idiomas.length > idiomasAElegir(p)) e.push(`Solo puedes elegir ${idiomasAElegir(p)} idiomas extra`);

  // Conjuros
  const hoja = calcular(p);
  const m = hoja.magia;
  const { fijos, elegibleDe } = trucosDeRaza(p);
  const trucosClase = m ? conjurosDisponibles(p.clase, 0).map((s) => s.id) : [];
  const trucosRaza = elegibleDe ? CONJUROS.filter((s) => s.nivel === 0 && s.clases.includes(elegibleDe)).map((s) => s.id) : [];
  const propios = p.trucos.filter((t) => !fijos.includes(t));
  const maxTrucos = (m?.trucos ?? 0) + (elegibleDe ? 1 : 0);
  if (propios.length > maxTrucos) e.push(`Solo puedes conocer ${maxTrucos} trucos`);
  if (propios.some((t) => !trucosClase.includes(t) && !trucosRaza.includes(t))) e.push('Hay trucos que no son de tu lista');
  if (p.conjuros.length && !m) e.push('Tu personaje aún no lanza conjuros');
  if (m) {
    const validos = new Set(
      Array.from({ length: m.nivelMax }, (_, i) => conjurosDisponibles(p.clase, i + 1))
        .flat()
        .map((s) => s.id),
    );
    if (p.conjuros.some((s) => !validos.has(s))) e.push('Hay conjuros que no son de tu lista o de un nivel que aún no alcanzas');
    const sinSiempre = p.conjuros.filter((s) => !m.siempre.includes(s));
    const max = conjurosAElegir(p);
    if (sinSiempre.length > max) e.push(`Solo puedes tener ${max} conjuros`);
    if (p.preparados.length) {
      if (p.clase !== 'mago') e.push('Solo el mago separa libro y conjuros preparados');
      if (p.preparados.some((s) => !p.conjuros.includes(s))) e.push('Solo puedes preparar conjuros de tu libro');
      if (p.preparados.length > (m.preparables ?? 0)) e.push(`Solo puedes preparar ${m.preparables} conjuros`);
    }
  }
  if (new Set(p.conjuros).size !== p.conjuros.length || new Set(p.trucos).size !== p.trucos.length) e.push('Conjuro repetido');
  if (p.nivel < 5 && p.xp >= XP_POR_NIVEL[p.nivel]) {
    // Puede subir de nivel: no es un error.
  }
  return e;
}

/** Valida, completa el estado (vida llena si es nuevo) y devuelve el personaje listo para guardar. */
export function prepararPersonaje(entrada: Personaje, anterior?: Personaje): Personaje {
  const hoja = calcular(entrada);
  const previo = entrada.estado ?? anterior?.estado;
  // Si subió la vida máxima (por ejemplo, al subir de nivel), se suma también a la actual.
  const ganancia = anterior && previo ? Math.max(0, hoja.pvMax - calcular(anterior).pvMax) : 0;
  const estado: EstadoPersonaje = previo
    ? { ...previo, pv: previo.condiciones.includes('muerto') ? previo.pv : Math.min(previo.pv + ganancia, hoja.pvMax) }
    : EstadoPersonaje.parse({ pv: hoja.pvMax });
  return { ...entrada, estado };
}

/** Lista de armas que la clase sabe usar (para el paso de equipo). */
export function armasCompetentes(p: Pick<Personaje, 'clase' | 'raza' | 'subraza'>) {
  const raza = razaPorId.get(p.raza);
  const sub = raza?.subrazas?.find((s) => s.id === p.subraza);
  const armasRaza = [...(raza?.competencias.armas ?? []), ...(sub?.competencias?.armas ?? [])];
  return ARMAS.filter((a) => competenteConArma(clasePorId.get(p.clase), armasRaza, a));
}

export { conjuroPorId };

/* ---------- Recursos que se gastan (espacios, furia, ki…) ---------- */

export const NOMBRE_RECURSO: Record<string, string> = {
  'espacio-1': 'Espacio de nivel 1',
  'espacio-2': 'Espacio de nivel 2',
  'espacio-3': 'Espacio de nivel 3',
  furia: 'Furia',
  ki: 'Ki',
  inspiracion: 'Inspiración bárdica',
  'tomar-aliento': 'Tomar aliento',
  'accion-subita': 'Acción súbita',
  'canalizar-divinidad': 'Canalizar divinidad',
  'forma-salvaje': 'Forma salvaje',
  'imponer-manos': 'Imponer las manos (PG)',
  'puntos-hechiceria': 'Puntos de hechicería',
  artilugios: 'Artilugios',
};

/** Recursos que se recuperan con descanso corto (el resto, con largo). */
export const RECURSOS_DESCANSO_CORTO = ['ki', 'artilugios', 'tomar-aliento', 'accion-subita', 'canalizar-divinidad', 'forma-salvaje'];

export function recursosMaximos(p: Personaje): Record<string, number> {
  const h = calcular(p);
  const n = p.nivel;
  const r: Record<string, number> = {};
  h.magia?.espacios.forEach((x, i) => x > 0 && (r[`espacio-${i + 1}`] = x));
  if (p.clase === 'barbaro') r.furia = n < 3 ? 2 : 3;
  if (p.clase === 'monje' && n >= 2) r.ki = n;
  if (p.clase === 'bardo') r.inspiracion = Math.max(1, h.mods.car);
  if (p.clase === 'guerrero') {
    r['tomar-aliento'] = 1;
    if (n >= 2) r['accion-subita'] = 1;
  }
  if ((p.clase === 'clerigo' && n >= 2) || (p.clase === 'paladin' && n >= 3)) r['canalizar-divinidad'] = 1;
  if (p.clase === 'druida' && n >= 2) r['forma-salvaje'] = 2;
  if (p.clase === 'paladin') r['imponer-manos'] = 5 * n;
  if (p.clase === 'hechicero' && n >= 2) r['puntos-hechiceria'] = n;
  if (p.clase === 'inventor') r.artilugios = Math.max(2, 1 + h.mods.int);
  return r;
}

/** Usos gastados de un recurso según el estado guardado. */
export function recursoUsado(p: Personaje, recurso: string): number {
  const e = p.estado;
  if (!e) return 0;
  const m = recurso.match(/^espacio-(\d)$/);
  return m ? (e.espaciosUsados[Number(m[1]) - 1] ?? 0) : (e.recursos[recurso] ?? 0);
}
