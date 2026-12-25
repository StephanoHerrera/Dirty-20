/** Contenido del juego (SRD 5.1 ES + material original). Tipado y compartido por servidor y cliente. */
import razasJson from '../../content/razas.json';
import clasesJson from '../../content/clases.json';
import conjurosJson from '../../content/conjuros.json';
import equipoJson from '../../content/equipo.json';
import habilidadesJson from '../../content/habilidades.json';
import trasfondosJson from '../../content/trasfondos.json';
import glosarioJson from '../../content/glosario.json';
import nombresJson from '../../content/nombres.json';

export type Car = 'fue' | 'des' | 'con' | 'int' | 'sab' | 'car';
export const CARS: Car[] = ['fue', 'des', 'con', 'int', 'sab', 'car'];
export const NOMBRE_CAR: Record<Car, string> = {
  fue: 'Fuerza',
  des: 'Destreza',
  con: 'Constitución',
  int: 'Inteligencia',
  sab: 'Sabiduría',
  car: 'Carisma',
};

export interface Rasgo {
  nombre: string;
  texto: string;
  nivel?: number;
}
interface Competencias {
  armas?: string[];
  habilidades?: string[];
  herramientas?: string[];
}
export interface Subraza {
  id: string;
  nombre: string;
  bonos: Partial<Record<Car, number>>;
  rasgos: Rasgo[];
  competencias?: Competencias;
  idiomasExtra?: number;
  trucoDe?: string;
  pvPorNivel?: number;
}
export interface Raza {
  id: string;
  nombre: string;
  resumen: string;
  bonos: Partial<Record<Car, number>>;
  bonosElegibles?: { cantidad: number; valor: number; excluye: Car[] };
  tamano: string;
  velocidad: number;
  vision: number;
  idiomas: string[];
  idiomasExtra: number;
  competencias: Competencias;
  habilidadesElegibles?: number;
  trucos?: string[];
  linajes?: { id: string; nombre: string; dano: string; forma: string; salvacion: Car }[];
  rasgos: Rasgo[];
  subrazas?: Subraza[];
}
export interface ConjurosClase {
  caracteristica: Car;
  lista: string;
  listaExtra?: string[];
  tipo: 'conocidos' | 'preparados' | 'pacto' | 'libro';
  desdeNivel: number;
  mitadNivel?: boolean;
  trucos: number[];
  conocidos?: number[];
  libro?: number[];
  espacios: number[][];
  siempre?: { nivel: number; conjuros: string[] }[];
}
export interface Clase {
  id: string;
  nombre: string;
  resumen: string;
  comoSeJuega: string;
  dificultad: 'facil' | 'media' | 'avanzada';
  dadoGolpe: number;
  prioridad: Car[];
  salvaciones: Car[];
  armaduras: string[];
  armas: string[];
  herramientas: string[];
  habilidades: { elige: number; de: string[] | 'todas' };
  defensaSinArmadura?: 'con' | 'sab' | 'draconica';
  pvExtraPorNivel?: number;
  pericia?: number;
  ataqueFurtivo?: string[];
  artesMarciales?: string[];
  equipo: { id: string; cantidad: number; equipado?: boolean }[];
  conjuros?: ConjurosClase;
  rasgos: Rasgo[];
  subclase: { id: string; nombre: string; nivel: number; rasgos: Rasgo[]; armaduras?: string[] };
}
export interface Conjuro {
  id: string;
  nombre: string;
  nivel: number;
  escuela: string;
  ritual: boolean;
  tiempo: string;
  alcance: string;
  zona: 'personal' | 'toque' | 'cerca' | 'lejos';
  componentes: string;
  duracion: string;
  concentracion: boolean;
  clases: string[];
  descripcion: string;
  nivelSuperior?: string;
  mecanica: { tipo: string; ataque?: string; salvacion?: string; dano?: string; tipoDano?: string; curacion?: string };
}
export interface Arma {
  id: string;
  nombre: string;
  categoria: 'sencilla' | 'marcial';
  tipo: 'cuerpo' | 'distancia';
  dano: string;
  tipoDano: string;
  propiedades: string[];
  versatil?: string;
  alcance?: string;
  municion?: string;
  precio: string;
}
export interface Armadura {
  id: string;
  nombre: string;
  tipo: 'ligera' | 'media' | 'pesada' | 'escudo';
  ca: number;
  maxDes: number | null;
  fuerza?: number;
  sigiloDesventaja: boolean;
  precio: string;
}
export interface ObjetoCatalogo {
  id: string;
  nombre: string;
  descripcion: string;
  precio: string;
  curacion?: string;
}
export interface Habilidad {
  id: string;
  nombre: string;
  caracteristica: Car;
  ayuda: string;
}
export interface Trasfondo {
  id: string;
  nombre: string;
  resumen: string;
  habilidades: string[];
  herramientas: string[];
  idiomasExtra: number;
  equipo: { id: string; cantidad: number }[];
  oro: number;
  rasgo: Rasgo;
  sugerencias: Record<'personalidad' | 'ideal' | 'vinculo' | 'defecto', string[]>;
}
export interface Monstruo {
  id: string;
  nombre: string;
  tipo: string;
  tamano: string;
  ca: number;
  pv: number;
  pvDados: string;
  velocidad: string;
  caracteristicas: Record<Car, number>;
  desafio: number;
  desafioTexto: string;
  px: number;
  rasgos: Rasgo[];
  acciones: (Rasgo & { ataque?: { tipo: string; bono: number; dano: string; tipoDano: string } })[];
  [k: string]: unknown;
}

export const RAZAS = razasJson as Raza[];
export const CLASES = clasesJson as Clase[];
export const CONJUROS = conjurosJson as Conjuro[];
export const ARMAS = equipoJson.armas as Arma[];
export const ARMADURAS = equipoJson.armaduras as Armadura[];
export const OBJETOS = equipoJson.objetos as ObjetoCatalogo[];
export const HABILIDADES = habilidadesJson as Habilidad[];
export const TRASFONDOS = trasfondosJson as Trasfondo[];
export const GLOSARIO = glosarioJson as { id: string; termino: string; texto: string }[];
export const NOMBRES = nombresJson as unknown as {
  porRaza: Record<string, string>;
  apodos: string[];
} & Record<string, { inicio: string[]; medio: string[]; final: string[] }>;

const indice = <T extends { id: string }>(xs: T[]) => new Map(xs.map((x) => [x.id, x]));
export const razaPorId = indice(RAZAS);
export const clasePorId = indice(CLASES);
export const conjuroPorId = indice(CONJUROS);
export const armaPorId = indice(ARMAS);
export const armaduraPorId = indice(ARMADURAS);
export const objetoPorId = indice(OBJETOS);
export const habilidadPorId = indice(HABILIDADES);
export const trasfondoPorId = indice(TRASFONDOS);
export const glosarioPorId = indice(GLOSARIO);

export function nombreObjeto(id: string): string | undefined {
  return armaPorId.get(id)?.nombre ?? armaduraPorId.get(id)?.nombre ?? objetoPorId.get(id)?.nombre;
}

/** Precio del catálogo en piezas de oro, redondeado hacia arriba («5 pp» = 1 po). «1 po (20)» trae 20 piezas. */
export function precioEnPo(precio: string): { po: number; cantidad: number } | null {
  const m = precio.match(/^(\d+)\s*(po|pp|pc)(?:\s*\((\d+)\))?/);
  if (!m) return null;
  const valor = Number(m[1]) / (m[2] === 'po' ? 1 : m[2] === 'pp' ? 10 : 100);
  return { po: Math.max(1, Math.ceil(valor)), cantidad: m[3] ? Number(m[3]) : 1 };
}

/** Lo máximo que cuesta algo que «ya tenías preparado». */
export const MAX_PREPARADO_PO = 50;

/** Objetos y armas que se pueden «haber comprado antes» (con precio y hasta MAX_PREPARADO_PO). */
export const PREPARABLES = [...OBJETOS, ...ARMAS]
  .map((o) => ({ id: o.id, nombre: o.nombre, precio: precioEnPo(o.precio) }))
  .filter((o): o is { id: string; nombre: string; precio: { po: number; cantidad: number } } => !!o.precio && o.precio.po <= MAX_PREPARADO_PO)
  .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
