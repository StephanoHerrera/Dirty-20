/**
 * Extrae ~30 monstruos para niveles 1-5 del SRD 5.1 ES → content/monstruos.json
 * Uso: npx tsx scripts/srd/monstruos.ts <srd.txt>
 */
import { guardarJson, leerLineas, slug, unirParrafos } from './comun';

/** Selección para personajes de nivel 1 a 5 (nombre exacto en el SRD). */
const ELEGIDOS = [
  'Rata gigante', 'Kobold', 'Bandido', 'Sectario', 'Esqueleto', 'Goblin', 'Lobo', 'Zombi', 'Acólito', 'Guardia',
  'Hobgoblin', 'Orco', 'Gnoll', 'Sombra', 'Matón', 'Gul', 'Araña gigante', 'Huargo', 'Osgo', 'Diablillo',
  'Arpía', 'Sectario fanático', 'Oso pardo', 'Gárgola', 'Ogro', 'Capitán bandido', 'Mimeto', 'Cubo gelatinoso', 'Tumulario', 'Mantícora',
  'Hombre lobo', 'Basilisco',
];

const TIPOS = 'Aberración|Autómata|Bestia|Celestial|Cieno|Dragón|Elemental|Feérico|Gigante|Humanoide|Infernal|Monstruosidad|Muerto viviente|Planta|Enjambre';
const RE_TIPO = new RegExp(`^(${TIPOS})s? (Diminut[oa]|Pequeñ[oa]|Median[oa]|Grande|Enorme|Gargantuesc[oa])(?: \\(([^)]+)\\))?, (.+)$`);
const CAR = ['fue', 'des', 'con', 'int', 'sab', 'car'] as const;

// A veces el tipo y la CA vienen en la misma línea: se separan.
const lineas = leerLineas(process.argv[2]).flatMap((l) =>
  new RegExp(`^(${TIPOS})s? .* Clase de Armadura:`).test(l) ? [l.slice(0, l.indexOf(' Clase de Armadura:')), l.slice(l.indexOf('Clase de Armadura:'))] : [l],
);
const inicios: number[] = [];
for (let i = 1; i < lineas.length; i++) if (RE_TIPO.test(lineas[i]) && /Clase de Armadura/.test(lineas[i + 1] ?? '')) inicios.push(i);

const todos = new Map<string, any>();
for (let k = 0; k < inicios.length; k++) {
  const i = inicios[k];
  const nombre = lineas[i - 1];
  const fin = k + 1 < inicios.length ? inicios[k + 1] - 1 : lineas.length;
  const bloque = lineas.slice(i + 1, fin);
  const [, tipo, tamano, etiqueta, alineamiento] = lineas[i].match(RE_TIPO)!;

  // Cabecera hasta "Desafío"
  let h = 0;
  let cab = '';
  while (h < bloque.length && !/Desafío:/.test(cab)) cab += ' ' + bloque[h++];
  // Lo que sigue a "Desafío: X (Y PX)" en la misma línea ya es un rasgo.
  const corte = cab.match(/Desafío: [\d/]+ \([^)]*\)/);
  const sobra = corte ? cab.slice(corte.index! + corte[0].length).trim() : '';
  if (corte) cab = cab.slice(0, corte.index! + corte[0].length);
  let cuerpo = [...(sobra ? [sobra] : []), ...bloque.slice(h)];
  const variante = cuerpo.findIndex((l) => /^Variante/.test(l));
  if (variante >= 0) cuerpo = cuerpo.slice(0, variante);
  const resto = unirParrafos(cuerpo);
  const campo = (n: string) => cab.match(new RegExp(`${n}:\\s*(.*?)(?=\\s+(?:Clase de Armadura|Puntos de golpe|Velocidad|FUE DES|Tiradas de salvación|Habilidades|Vulnerabilidad(?:es)? a daño|Resistencia(?:s)? a daño|Inmunidad(?:es)? a daño|Inmunidad(?:es)? a estados|Sentidos|Idiomas|Desafío):|$)`))?.[1].trim();

  const ca = campo('Clase de Armadura') ?? '';
  const pv = campo('Puntos de golpe') ?? '';
  const stats = cab.match(/FUE DES CON INT SAB CAR\s+((?:\d+ \([−+-]?\d+\)\s*){6})/)?.[1].match(/\d+(?= \()/g)?.map(Number);
  const desafio = campo('Desafío') ?? '';
  const [, cr, px] = desafio.match(/^([\d/]+) \(([\d.,]+) PX\)/) ?? [];

  const secciones: Record<'rasgos' | 'acciones' | 'reacciones', { nombre: string; texto: string }[]> = { rasgos: [], acciones: [], reacciones: [] };
  let actual: keyof typeof secciones = 'rasgos';
  for (const p of resto) {
    if (p === 'Acciones') { actual = 'acciones'; continue; }
    if (p === 'Reacciones') { actual = 'reacciones'; continue; }
    if (p === 'Acciones legendarias') break;
    // Una línea puede traer varios ataques pegados: "Cimitarra. Ataque… Arco corto. Ataque…"
    // y los rasgos van con Mayúsculas Iniciales: "… criatura. Olfato Agudo. La rata…"
    const partes = p
      .split(/(?<=\.) (?=[A-ZÁÉÍÓÚÑ][^.]{0,40}\. (?:Ataque (?:con arma|de conjuro)|Recarga))/)
      .flatMap((x) => x.split(/(?<=[.)]) (?=[A-ZÁÉÍÓÚÑ][\wáéíóúñü]+(?: (?:de|del|en|la|el|por|a|y|cual|con|sin|los|las|[A-ZÁÉÍÓÚÑ][\wáéíóúñü]+))*(?: \([^)]*\))?\. )/));
    for (const parte of partes) {
      const m = parte.match(/^([A-ZÁÉÍÓÚÑ][^.]{0,50}?(?:\([^)]*\))?)\.\s+(.*)$/s);
      if (m) secciones[actual].push({ nombre: m[1], texto: m[2] });
      else if (secciones[actual].length) secciones[actual].at(-1)!.texto += '\n' + parte;
    }
  }

  const acciones = secciones.acciones.map((a) => {
    const atk = a.texto.match(/Ataque (?:con arma|de conjuro) (cuerpo a cuerpo|a distancia|cuerpo a cuerpo o a distancia): \+(\d+) a impactar.*?Impacto: \d+ \((\d+d\d+(?: [+−-] \d+)?)\) de daño (?:de )?([\wáéíóúñü]+)/s);
    return atk
      ? {
          ...a,
          ataque: {
            tipo: atk[1] === 'cuerpo a cuerpo' ? 'cuerpo' : atk[1] === 'a distancia' ? 'distancia' : 'ambos',
            bono: Number(atk[2]),
            dano: atk[3].replace(/\s/g, '').replace('−', '-'),
            tipoDano: atk[4],
          },
        }
      : a;
  });

  todos.set(nombre, {
    id: slug(nombre),
    nombre,
    tipo: tipo.toLowerCase(),
    tamano: tamano.toLowerCase(),
    ...(etiqueta ? { etiqueta } : {}),
    alineamiento,
    ca: Number(ca.match(/^\d+/)?.[0]),
    caTexto: ca,
    pv: Number(pv.match(/^\d+/)?.[0]),
    pvDados: pv.match(/\(([^)]+)\)/)?.[1].replace(/\s/g, '').replace('−', '-') ?? '',
    velocidad: campo('Velocidad') ?? '',
    caracteristicas: stats ? Object.fromEntries(CAR.map((c, j) => [c, stats[j]])) : null,
    ...(campo('Tiradas de salvación') ? { salvaciones: campo('Tiradas de salvación') } : {}),
    ...(campo('Habilidades') ? { habilidades: campo('Habilidades') } : {}),
    ...(campo('Vulnerabilidad(?:es)? a daño') ? { vulnerabilidades: campo('Vulnerabilidad(?:es)? a daño') } : {}),
    ...(campo('Resistencia(?:s)? a daño') ? { resistencias: campo('Resistencia(?:s)? a daño') } : {}),
    ...(campo('Inmunidad(?:es)? a daño') ? { inmunidades: campo('Inmunidad(?:es)? a daño') } : {}),
    ...(campo('Inmunidad(?:es)? a estados') ? { inmunidadEstados: campo('Inmunidad(?:es)? a estados') } : {}),
    sentidos: campo('Sentidos') ?? '',
    idiomas: campo('Idiomas') ?? '',
    desafio: cr?.includes('/') ? Number(cr.split('/')[0]) / Number(cr.split('/')[1]) : Number(cr),
    desafioTexto: cr,
    px: Number((px ?? '0').replace(/[.,]/g, '')),
    rasgos: secciones.rasgos,
    acciones,
    ...(secciones.reacciones.length ? { reacciones: secciones.reacciones } : {}),
  });
}

// Texto ajeno que el PDF pegó al final de algunas fichas.
const SOBRANTES: Record<string, string[]> = {
  Bandido: ['Los piratas son los bandidos del mar'],
  Zombi: ['Efecto Desventaja en pruebas de característica', 'Conjuros', 'Portales'],
};
for (const [n, quitar] of Object.entries(SOBRANTES)) {
  const m = todos.get(n);
  if (m) m.acciones = m.acciones.filter((a: { nombre: string }) => !quitar.some((q) => a.nombre.startsWith(q)));
}

const faltan = ELEGIDOS.filter((n) => !todos.has(n));
const elegidos = ELEGIDOS.filter((n) => todos.has(n)).map((n) => todos.get(n)).sort((a, b) => a.desafio - b.desafio);
guardarJson('content/monstruos.json', elegidos);
console.log(`${todos.size} fichas en el SRD, ${elegidos.length} elegidas.`);
console.log('No encontrados:', faltan);
if (process.argv[3] === '--lista') console.log([...todos.values()].filter((m) => m.desafio <= 3).map((m) => `${m.nombre} (${m.desafioTexto})`).join(', '));
