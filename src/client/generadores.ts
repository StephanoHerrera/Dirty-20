import { CLASES, CONJUROS, NOMBRES, RAZAS, TRASFONDOS, clasePorId, razaPorId, trasfondoPorId } from '../shared/contenido';
import {
  VALORES_ESTANDAR,
  acomodar,
  conjurosAElegir,
  conjurosDisponibles,
  habilidadesAElegir,
  habilidadesFijas,
  opcionesHabilidades,
  trucosDeRaza,
  calcular,
  Personaje,
  type ObjetoInventario,
  type PersonajeEntrada,
} from '../shared/personaje';
import { nombreObjeto } from '../shared/contenido';

// Solo para decisiones de la interfaz (nombres, sugerencias). Los dados salen del servidor.
export const alAzar = <T,>(xs: readonly T[]): T => xs[Math.floor(Math.random() * xs.length)];
export const barajar = <T,>(xs: readonly T[]): T[] => [...xs].sort(() => Math.random() - 0.5);

export function generarNombre(razaId: string): string {
  const grupo = NOMBRES[NOMBRES.porRaza[razaId] ?? 'comun'];
  const nombre = alAzar(grupo.inicio) + alAzar(grupo.medio) + alAzar(grupo.final);
  return Math.random() < 0.35 ? `${nombre} ${alAzar(NOMBRES.apodos)}` : nombre;
}

export function equipoRecomendado(claseId: string, trasfondoId: string): ObjetoInventario[] {
  const items = [...(clasePorId.get(claseId)?.equipo ?? []), ...(trasfondoPorId.get(trasfondoId)?.equipo ?? [])];
  const out: ObjetoInventario[] = [];
  for (const i of items) {
    const ya = out.find((o) => o.id === i.id);
    if (ya) ya.cantidad += i.cantidad;
    else out.push({ id: i.id, nombre: nombreObjeto(i.id) ?? i.id, cantidad: i.cantidad, ...('equipado' in i && i.equipado ? { equipado: true } : {}) });
  }
  return out;
}

/** "Sorpréndeme": un personaje completo y válido al azar. */
export function personajeSorpresa(): Personaje {
  return personajeCon({});
}

/**
 * Un personaje completo y válido con lo que se eligió (raza, clase, nombre…); lo demás se decide solo,
 * con buen criterio: las mejores características para la clase, su equipo y sus habilidades.
 */
export function personajeCon(o: { raza?: string; clase?: string; trasfondo?: string; nombre?: string }): Personaje {
  const raza = (o.raza && razaPorId.get(o.raza)) || alAzar(RAZAS);
  const sub = raza.subrazas ? alAzar(raza.subrazas) : undefined;
  const clase = (o.clase && clasePorId.get(o.clase)) || alAzar(CLASES);
  const trasfondo = (o.trasfondo && trasfondoPorId.get(o.trasfondo)) || alAzar(TRASFONDOS);
  const borrador: PersonajeEntrada = {
    nombre: o.nombre?.trim() || generarNombre(raza.id),
    raza: raza.id,
    subraza: sub?.id,
    linaje: raza.linajes ? alAzar(raza.linajes).id : undefined,
    ancestro: clase.id === 'hechicero' ? alAzar(razaPorId.get('draconido')!.linajes!).id : undefined,
    clase: clase.id,
    trasfondo: trasfondo.id,
    metodo: 'estandar',
    base: acomodar(VALORES_ESTANDAR, clase.prioridad),
    bonosElegidos: raza.bonosElegibles
      ? barajar(clase.prioridad.filter((c) => !raza.bonosElegibles!.excluye.includes(c)).slice(0, 3)).slice(0, raza.bonosElegibles.cantidad)
      : [],
    estiloCombate: clase.id === 'guerrero' ? 'defensa' : undefined,
    equipo: equipoRecomendado(clase.id, trasfondo.id),
    oro: trasfondo.oro,
    identidad: {
      personalidad: alAzar(trasfondo.sugerencias.personalidad),
      ideal: alAzar(trasfondo.sugerencias.ideal),
      vinculo: alAzar(trasfondo.sugerencias.vinculo),
      defecto: alAzar(trasfondo.sugerencias.defecto),
      historia: '',
    },
  };
  const p = Personaje.parse(borrador);
  completarElecciones(p);
  return p;
}

/** Rellena al azar las elecciones que falten (habilidades, pericias, trucos, conjuros). */
export function completarElecciones(p: Personaje) {
  const fijas = habilidadesFijas(p);
  const clase = clasePorId.get(p.clase)!;
  const faltan = habilidadesAElegir(p) - p.habilidades.filter((h) => !fijas.includes(h)).length;
  const deClase = barajar(opcionesHabilidades(p).filter((h) => !fijas.includes(h) && !p.habilidades.includes(h)));
  p.habilidades.push(...deClase.slice(0, Math.min(faltan, clase.habilidades.elige)));
  const extra = habilidadesAElegir(p) - p.habilidades.filter((h) => !fijas.includes(h)).length;
  if (extra > 0) {
    const otras = barajar(Object.keys(calcular(p).habilidades).filter((h) => !fijas.includes(h) && !p.habilidades.includes(h)));
    p.habilidades.push(...otras.slice(0, extra));
  }
  if (clase.pericia && p.pericias.length < clase.pericia) {
    p.pericias = barajar([...fijas, ...p.habilidades]).slice(0, clase.pericia);
  }

  const hoja = calcular(p);
  const { fijos, elegibleDe } = trucosDeRaza(p);
  p.trucos = [...new Set([...fijos, ...p.trucos])];
  if (hoja.magia) {
    const n = hoja.magia.trucos - p.trucos.filter((t) => !fijos.includes(t)).length;
    p.trucos.push(...barajar(conjurosDisponibles(p.clase, 0).filter((s) => !p.trucos.includes(s.id))).slice(0, Math.max(0, n)).map((s) => s.id));
    const siempre = hoja.magia.siempre;
    p.conjuros = [...new Set([...siempre, ...p.conjuros])];
    const faltanConj = conjurosAElegir(p) - p.conjuros.filter((s) => !siempre.includes(s)).length;
    const disponibles = Array.from({ length: hoja.magia.nivelMax }, (_, i) => conjurosDisponibles(p.clase, i + 1)).flat();
    p.conjuros.push(...barajar(disponibles.filter((s) => !p.conjuros.includes(s.id))).slice(0, Math.max(0, faltanConj)).map((s) => s.id));
    if (p.clase === 'mago') p.preparados = p.conjuros.slice(0, hoja.magia.preparables);
  }
  if (elegibleDe && p.trucos.filter((t) => !fijos.includes(t)).length < (hoja.magia?.trucos ?? 0) + 1) {
    const opciones = CONJUROS.filter((s) => s.nivel === 0 && s.clases.includes(elegibleDe) && !p.trucos.includes(s.id));
    p.trucos.push(alAzar(opciones).id);
  }
}

export { razaPorId };
