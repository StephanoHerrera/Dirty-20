/**
 * Extrae los conjuros de nivel 0 a 3 del SRD 5.1 ES → content/conjuros.json
 * Uso: npx tsx scripts/srd/conjuros.ts <srd.txt>
 */
import { guardarJson, leerLineas, slug, unirParrafos } from './comun';

const ESCUELAS = ['Abjuración', 'Adivinación', 'Conjuración', 'Encantamiento', 'Evocación', 'Ilusión', 'Ilusionismo', 'Nigromancia', 'Transmutación'];
const RE_ESCUELA = new RegExp(`^(${ESCUELAS.join('|')}) (?:nivel (\\d)|\\(truco\\))( \\(ritual\\))?$`);
const CLASES: Record<string, string> = {
  bardo: 'bardo',
  brujo: 'brujo',
  clérigo: 'clerigo',
  druida: 'druida',
  explorador: 'explorador',
  hechicero: 'hechicero',
  mago: 'mago',
  paladín: 'paladin',
};
const CARACTERISTICAS: Record<string, string> = {
  Fuerza: 'fue',
  Destreza: 'des',
  Constitución: 'con',
  Inteligencia: 'int',
  Sabiduría: 'sab',
  Carisma: 'car',
};

const lineas = leerLineas(process.argv[2]);

// 1. Bloques de conjuro
const inicio = lineas.indexOf('Descripciones de conjuros');
const conjuros: any[] = [];
const indices: number[] = [];
for (let i = inicio; i < lineas.length; i++) if (RE_ESCUELA.test(lineas[i]) && lineas[i + 1]?.startsWith('Tiempo de lanzamiento:')) indices.push(i);

for (let k = 0; k < indices.length; k++) {
  const i = indices[k];
  const [, escuela, nivelTxt, ritual] = lineas[i].match(RE_ESCUELA)!;
  const nivel = nivelTxt ? Number(nivelTxt) : 0;
  const nombre = lineas[i - 1];
  const fin = k + 1 < indices.length ? indices[k + 1] - 1 : lineas.findIndex((l, j) => j > i && l === 'Objetos mágicos');
  // Cabecera: hasta la línea que contiene "Duración:"
  let j = i + 1;
  let cabecera = lineas[j];
  while (!/Duración:/.test(cabecera)) cabecera += ' ' + lineas[++j];
  const cuerpo = unirParrafos(lineas.slice(j + 1, fin));
  if (nivel > 3) continue;

  const campo = (n: string, sig: string | null) => {
    const m = cabecera.match(new RegExp(`${n}:\\s*(.*?)\\s*${sig ? sig + ':' : '$'}`));
    return m?.[1].trim() ?? '';
  };
  const tiempo = campo('Tiempo de lanzamiento', 'Alcance');
  const alcance = campo('Alcance', 'Componentes');
  const componentes = campo('Componentes', 'Duración').replace(/\s*\(.*$/, '').replace(/,\s*$/, '');
  const duracion = campo('Duración', null);

  const superiorIdx = cuerpo.findIndex((p) => /^A niveles superiores\./.test(p));
  const descripcion = (superiorIdx >= 0 ? cuerpo.slice(0, superiorIdx) : cuerpo).join('\n\n');
  const nivelSuperior = superiorIdx >= 0 ? cuerpo.slice(superiorIdx).join('\n\n').replace(/^A niveles superiores\.\s*/, '') : undefined;

  conjuros.push({
    id: slug(nombre),
    nombre,
    nivel,
    escuela: escuela === 'Ilusionismo' ? 'Ilusión' : escuela,
    ritual: !!ritual,
    tiempo,
    alcance,
    zona: zona(alcance),
    componentes,
    duracion,
    concentracion: /^Concentración/i.test(duracion),
    clases: [] as string[],
    descripcion,
    ...(nivelSuperior ? { nivelSuperior } : {}),
    mecanica: mecanica(descripcion),
  });
}

// 2. Listas por clase
const porNombre = new Map(conjuros.map((c) => [c.nombre.toLowerCase(), c]));
const nombresOrdenados = [...porNombre.keys()].sort((a, b) => b.length - a.length);
const desconocidos: string[] = [];
for (const [titulo, clase] of Object.entries(CLASES)) {
  const a = lineas.indexOf(`Conjuros de ${titulo}`);
  let nivel = -1;
  for (let i = a + 1; i < lineas.length; i++) {
    const l = lineas[i];
    if (/^Conjuros de /.test(l) || l === 'Descripciones de conjuros') break;
    if (/^Trucos/.test(l)) { nivel = 0; continue; }
    const m = l.match(/^Nivel (\d)$/);
    if (m) { nivel = Number(m[1]); continue; }
    if (nivel < 0 || nivel > 3) continue;
    let resto = l.toLowerCase();
    while (resto.trim()) {
      resto = resto.trim();
      const n = nombresOrdenados.find((x) => resto.startsWith(x) && (resto.length === x.length || resto[x.length] === ' '));
      if (!n) {
        desconocidos.push(`${clase} ${nivel}: ${resto}`);
        break;
      }
      porNombre.get(n)!.clases.push(clase);
      resto = resto.slice(n.length);
    }
  }
}

function zona(alcance: string): 'personal' | 'toque' | 'cerca' | 'lejos' {
  if (/^Lanzador/i.test(alcance)) return 'personal';
  if (/^Toque/i.test(alcance)) return 'toque';
  const m = alcance.match(/([\d.,]+)\s*(m|km)/);
  if (!m) return 'lejos';
  const metros = Number(m[1].replace(/\./g, '').replace(',', '.')) * (m[2] === 'km' ? 1000 : 1);
  return metros <= 18 ? 'cerca' : 'lejos';
}

function mecanica(texto: string) {
  const m: Record<string, string> = {};
  const ataque = texto.match(/ataque (?:de|con) conjuro (cuerpo a cuerpo|a distancia)/);
  const salv = texto.match(/tirada de salvación de (Fuerza|Destreza|Constitución|Inteligencia|Sabiduría|Carisma)/);
  const dano = texto.match(/(\d+d\d+(?:\s*\+\s*\d+)?) (?:puntos )?de daño (?:de |del? tipo )?([a-zñáéíóú]+)/);
  const cura = texto.match(/recuper(?:a|an|en) una cantidad de puntos de golpe igual a (\d+d\d+)( \+ tu modificador por aptitud mágica)?/);
  if (ataque) m.tipo = 'ataque';
  else if (salv) m.tipo = 'salvacion';
  else if (cura) m.tipo = 'curacion';
  else if (dano) m.tipo = 'dano';
  else m.tipo = 'otro';
  if (ataque) m.ataque = ataque[1] === 'cuerpo a cuerpo' ? 'cuerpo' : 'distancia';
  if (salv) m.salvacion = CARACTERISTICAS[salv[1]];
  if (dano) {
    m.dano = dano[1].replace(/\s/g, '');
    if (dano[2] !== 'adicional') m.tipoDano = dano[2];
  }
  if (cura) m.curacion = cura[1] + (cura[2] ? '+mod' : '');
  return m;
}

conjuros.sort((a, b) => a.nivel - b.nivel || a.nombre.localeCompare(b.nombre, 'es'));
const sinClase = conjuros.filter((c) => !c.clases.length).map((c) => c.nombre);
guardarJson('content/conjuros.json', conjuros);
console.log(`${conjuros.length} conjuros (0-3). Por nivel:`, [0, 1, 2, 3].map((n) => conjuros.filter((c) => c.nivel === n).length));
console.log('Sin clase:', sinClase);
console.log('Nombres de lista no encontrados:', desconocidos);
