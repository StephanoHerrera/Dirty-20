import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { tirar, tirarFormula, type Azar } from '../../shared/dice';
import { CARS, HABILIDADES, NOMBRE_CAR, conjuroPorId, habilidadPorId, nombreObjeto, armaPorId, armaduraPorId, objetoPorId, type Car } from '../../shared/contenido';
import { monstruoPorId } from '../../shared/monstruos';
import { CONDICIONES, type EstadoJuego, type MonstruoEnJuego, type TiradaPendiente } from '../../shared/juego';
import {
  NOMBRE_RECURSO,
  RECURSOS_DESCANSO_CORTO,
  XP_POR_NIVEL,
  calcular,
  modificador,
  recursoUsado,
  recursosMaximos,
  conSigno,
  type Personaje,
} from '../../shared/personaje';
import type { ResultadoTirada, TipoMensaje } from '../../shared/types';
import type { FilaPersonaje, Jugador } from '../game/repo';
import { normalizar } from '../game/repo';
import type { DefinicionHerramienta } from '../llm';
import { combinarModo, influencias, type Modo, type TipoTirada } from '../../shared/condiciones';

/* ---------- Contexto ---------- */

export interface ImagenParaDM {
  id: string;
  nombre: string;
  tipo: string;
  descripcion: string;
  secreta?: boolean;
}

export interface Contexto {
  estado: EstadoJuego;
  personajes: FilaPersonaje[];
  jugadores: Jugador[];
  imagenes: ImagenParaDM[];
  azar: Azar;
  publicar: (m: { tipo: TipoMensaje; autor: string; autorId?: string | null; texto: string; tirada?: ResultadoTirada }) => void;
  revelar?: (imagenId: string) => void;
}

/** Error que se devuelve a la IA para que corrija su llamada. */
export class ErrorHerramienta extends Error {}

const falla = (m: string): never => {
  throw new ErrorHerramienta(m);
};

/* ---------- Búsquedas ---------- */

function buscarPJ(ctx: Contexto, nombre: string): FilaPersonaje {
  const n = normalizar(nombre);
  const pj =
    ctx.personajes.find((p) => p.id === nombre || normalizar(p.personaje.nombre) === n) ??
    ctx.personajes.find((p) => normalizar(p.personaje.nombre).split(/[\s«»"]+/).includes(n)) ??
    ctx.personajes.find((p) => normalizar(ctx.jugadores.find((j) => j.id === p.jugadorId)?.nombre ?? '') === n);
  if (!pj) falla(`No hay ningún personaje llamado «${nombre}». Personajes: ${ctx.personajes.map((p) => p.personaje.nombre).join(', ')}`);
  return pj!;
}

function buscarMonstruo(ctx: Contexto, idONombre: string): MonstruoEnJuego {
  const n = normalizar(idONombre);
  const m = ctx.estado.monstruos.find((x) => x.id === idONombre || normalizar(x.nombre) === n);
  if (!m) falla(`No hay ningún monstruo «${idONombre}» en juego. Monstruos: ${ctx.estado.monstruos.map((x) => `${x.id} (${x.nombre})`).join(', ') || 'ninguno'}`);
  return m!;
}

type Objetivo = { tipo: 'pj'; pj: FilaPersonaje } | { tipo: 'monstruo'; m: MonstruoEnJuego };

function buscarObjetivo(ctx: Contexto, nombre: string): Objetivo {
  const n = normalizar(nombre);
  const m = ctx.estado.monstruos.find((x) => x.id === nombre || normalizar(x.nombre) === n);
  if (m) return { tipo: 'monstruo', m };
  return { tipo: 'pj', pj: buscarPJ(ctx, nombre) };
}

const estadoPJ = (p: Personaje) => {
  p.estado ??= { pv: calcular(p).pvMax, pvTemp: 0, condiciones: [], espaciosUsados: [], dadosGolpeUsados: 0, salvacionesMuerte: { exitos: 0, fallos: 0 }, recursos: {}, inspirado: false };
  return p.estado;
};

const jugadorDe = (ctx: Contexto, pj: FilaPersonaje) => ctx.jugadores.find((j) => j.id === pj.jugadorId);

/* ---------- Vida ---------- */

/** En dificultad «tranquila» nadie muere: al tercer fallo queda estable en vez de morir. */
const sinMuerte = (ctx?: Pick<Contexto, 'estado'>) => ctx?.estado.sesionCero?.dificultad === 'tranquila';

function morirOSalvarse(p: Personaje, tranquila: boolean): string {
  const e = estadoPJ(p);
  if (tranquila) {
    e.condiciones = e.condiciones.filter((c) => c !== 'estable');
    e.condiciones.push('estable');
    e.salvacionesMuerte = { exitos: 0, fallos: 0 };
    return ` En esta mesa nadie muere: ${p.nombre} queda inconsciente pero a salvo (estable).`;
  }
  e.condiciones.push('muerto');
  return ` ${p.nombre} ha muerto.`;
}

export function danarPJ(pj: FilaPersonaje, cantidad: number, critico = false, tranquila = false): string {
  const p = pj.personaje;
  const e = estadoPJ(p);
  const max = calcular(p).pvMax;
  if (e.condiciones.includes('muerto')) return `${p.nombre} ya está muerto.`;
  let resto = cantidad;
  const absorbe = Math.min(e.pvTemp, resto);
  e.pvTemp -= absorbe;
  resto -= absorbe;
  const antes = e.pv;
  e.pv = Math.max(0, e.pv - resto);
  let extra = '';
  if (e.pv === 0 && resto > 0) {
    if (!e.condiciones.includes('inconsciente')) e.condiciones.push('inconsciente');
    e.condiciones = e.condiciones.filter((c) => c !== 'estable');
    if (antes === 0) {
      // Daño estando a 0 PG: un fallo de salvación de muerte (dos si es crítico).
      e.salvacionesMuerte.fallos = Math.min(3, e.salvacionesMuerte.fallos + (critico ? 2 : 1));
      extra = ` Ya estaba a 0 PG: ${critico ? 'dos fallos' : 'un fallo'} de salvación de muerte (${e.salvacionesMuerte.fallos}/3).`;
      if (e.salvacionesMuerte.fallos >= 3) extra += morirOSalvarse(p, tranquila);
    } else extra = ' ¡Cae inconsciente a 0 PG!';
  }
  return `${p.nombre} recibe ${cantidad} de daño${absorbe ? ` (${absorbe} absorbidos por PG temporales)` : ''}: PV ${e.pv}/${max}.${extra}`;
}

export function curarPJ(pj: FilaPersonaje, cantidad: number, revivir = false): string {
  const p = pj.personaje;
  const e = estadoPJ(p);
  const max = calcular(p).pvMax;
  if (e.condiciones.includes('muerto')) {
    if (!revivir) falla(`${p.nombre} está muerto: solo una magia como Revivir puede traerlo de vuelta (usa curar con revivir: true).`);
    e.condiciones = e.condiciones.filter((c) => c !== 'muerto');
  }
  e.pv = Math.min(max, e.pv + cantidad);
  if (e.pv > 0) {
    e.condiciones = e.condiciones.filter((c) => c !== 'inconsciente' && c !== 'estable');
    e.salvacionesMuerte = { exitos: 0, fallos: 0 };
  }
  return `${p.nombre} recupera ${cantidad} PG: PV ${e.pv}/${max}.`;
}

/** Salvación de muerte: d20 sin modificadores. */
export function salvacionMuerte(pj: FilaPersonaje, d20: number, tranquila = false): string {
  const p = pj.personaje;
  const e = estadoPJ(p);
  const s = e.salvacionesMuerte;
  if (d20 === 20) {
    e.pv = 1;
    e.condiciones = e.condiciones.filter((c) => c !== 'inconsciente' && c !== 'estable');
    e.salvacionesMuerte = { exitos: 0, fallos: 0 };
    return `${p.nombre} — salvación de muerte: ¡20 natural! Recupera 1 PG y despierta.`;
  }
  if (d20 === 1) s.fallos = Math.min(3, s.fallos + 2);
  else if (d20 >= 10) s.exitos = Math.min(3, s.exitos + 1);
  else s.fallos = Math.min(3, s.fallos + 1);
  let texto = `${p.nombre} — salvación de muerte: ${d20} → ${d20 >= 10 ? 'éxito' : d20 === 1 ? 'dos fallos (1 natural)' : 'fallo'} (éxitos ${s.exitos}/3, fallos ${s.fallos}/3).`;
  if (s.fallos >= 3) {
    texto += morirOSalvarse(p, tranquila);
  } else if (s.exitos >= 3) {
    e.condiciones.push('estable');
    e.salvacionesMuerte = { exitos: 0, fallos: 0 };
    texto += ` ${p.nombre} queda estable (inconsciente, pero ya no se muere).`;
  }
  return texto;
}

const necesitaSalvarMuerte = (p: Personaje) => {
  const e = p.estado;
  return !!e && e.pv === 0 && !e.condiciones.includes('estable') && !e.condiciones.includes('muerto');
};

/* ---------- Concentración ---------- */

/** Nombre legible de un conjuro (id o texto libre). */
const nombreConjuro = (id: string) => conjuroPorId.get(id)?.nombre ?? id;

/**
 * Daño a un personaje con todo lo que trae: en «tranquila» nadie muere, y si se estaba concentrando
 * se le pide sola la salvación de Constitución (o pierde el conjuro si cae a 0 PG).
 */
export function danarPJConEfectos(ctx: Contexto, pj: FilaPersonaje, cantidad: number, critico = false, avisos?: string[]): string {
  // Los avisos se publican después del mensaje del golpe, para que se lean en orden.
  const avisar = (t: string) => (avisos ? avisos.push(t) : ctx.publicar({ tipo: 'sistema', autor: 'DM', texto: t }));
  const texto = danarPJ(pj, cantidad, critico, sinMuerte(ctx));
  const p = pj.personaje;
  const e = p.estado;
  if (!e?.concentracion || cantidad <= 0) return texto;
  const conjuro = nombreConjuro(e.concentracion);
  if (e.pv === 0) {
    e.concentracion = undefined;
    ctx.estado.tiradasPendientes = ctx.estado.tiradasPendientes.filter((t) => !(t.personajeId === pj.id && t.concentracion));
    avisar(`🧠 ${p.nombre} pierde la concentración: ${conjuro} termina.`);
    return texto;
  }
  const cd = Math.max(10, Math.floor(cantidad / 2));
  const ya = ctx.estado.tiradasPendientes.find((t) => t.personajeId === pj.id && t.concentracion);
  if (ya) ya.cd = Math.max(ya.cd ?? 10, cd);
  else {
    const info = bonoDeTirada(p, { tipo: 'salvacion', caracteristica: 'con' });
    ctx.estado.tiradasPendientes.push({
      id: `t-${randomUUID().slice(0, 8)}`,
      personajeId: pj.id,
      jugadorId: pj.jugadorId,
      nombre: p.nombre,
      tipo: 'salvacion',
      caracteristica: 'con',
      cd,
      modo: 'normal',
      motivo: `mantener ${conjuro}`,
      etiqueta: 'Tira Salvación de Constitución',
      bono: info.bono,
      riesgo: `pierdes la concentración y ${conjuro} termina`,
      concentracion: true,
    });
  }
  avisar(`🧠 ${p.nombre} recibió daño mientras se concentra en ${conjuro}: tira salvación de Constitución (CD ${ya?.cd ?? cd}).`);
  return texto;
}

function danarMonstruo(m: MonstruoEnJuego, cantidad: number): string {
  m.pv = Math.max(0, m.pv - cantidad);
  if (m.pv === 0 && !m.condiciones.includes('muerto')) m.condiciones.push('muerto');
  return `${m.nombre} recibe ${cantidad} de daño: PV ${m.pv}/${m.pvMax}.${m.pv === 0 ? ' ¡Queda fuera de combate!' : ''}`;
}

/* ---------- Tiradas pedidas a jugadores ---------- */

/* ---------- Monstruos ---------- */

type AccionAtaque = { nombre: string; ataque: { bono: number; dano: string; tipoDano: string } };

/** Un monstruo ataca a un personaje: el servidor tira ataque y daño y los aplica. */
function ataqueMonstruo(ctx: Contexto, m: MonstruoEnJuego, accion: AccionAtaque, pj: FilaPersonaje, modoBase: Modo = 'normal'): string {
  const ca = calcular(pj.personaje).ca;
  const { modo, razon } = combinarModo(modoBase, influencias('ataque', m.condiciones, pj.personaje.estado?.condiciones ?? []));
  const r = tirar({ cantidad: 1, caras: 20, modificador: accion.ataque.bono, modo }, ctx.azar, true);
  const impacta = !r.natural1 && (r.natural20 || r.total >= ca);
  const avisos: string[] = [];
  let texto = `${m.nombre} — ${accion.nombre} contra ${pj.personaje.nombre}: ${r.texto} vs CA ${ca} → ${r.natural20 ? '¡CRÍTICO!' : impacta ? 'impacta' : 'falla'}.`;
  if (impacta) {
    const d = tirarFormula(accion.ataque.dano, ctx.azar, r.natural20);
    texto += ` Daño ${d.texto} ${accion.ataque.tipoDano}. ${danarPJConEfectos(ctx, pj, d.total, r.natural20, avisos)}`;
  }
  if (razon) texto += ` (${razon})`;
  ctx.publicar({ tipo: 'tirada', autor: m.nombre, texto, tirada: { ...r, etiqueta: `${accion.nombre} → ${pj.personaje.nombre}`, exito: impacta, ...(razon ? { razon } : {}) } });
  for (const t of avisos) ctx.publicar({ tipo: 'sistema', autor: 'DM', texto: t });
  return [texto, ...avisos].join(' ');
}

const NO_ACTUA = ['incapacitado', 'aturdido', 'paralizado', 'inconsciente', 'petrificado', 'muerto'];

/**
 * Turno automático de un monstruo: ataca con una de sus armas a un personaje en pie.
 * A quién: al azar, al más débil (menos PV) o al más fuerte. En «letal», por defecto, al más débil.
 */
export function turnoMonstruo(ctx: Contexto, m: MonstruoEnJuego): string {
  const no = m.condiciones.find((c) => NO_ACTUA.includes(c));
  if (no) return `${m.nombre} no puede actuar (${no}).`;
  const ataques = (monstruoPorId.get(m.monstruoId)?.acciones ?? []).filter((x) => x.ataque) as AccionAtaque[];
  if (!ataques.length) return `${m.nombre} no tiene ataques: decide tú qué hace (narra su acción).`;
  const enPie = ctx.personajes.filter((p) => !jugadorDe(ctx, p)?.ausente && (p.personaje.estado?.pv ?? 1) > 0 && !p.personaje.estado?.condiciones.includes('muerto'));
  if (!enPie.length) return `${m.nombre} no tiene a quién atacar: todos están en el suelo.`;
  const tactica = m.tactica ?? (ctx.estado.sesionCero?.dificultad === 'letal' ? 'debil' : 'azar');
  const pv = (p: FilaPersonaje) => p.personaje.estado?.pv ?? calcular(p.personaje).pvMax;
  const objetivo =
    tactica === 'debil' ? [...enPie].sort((x, y) => pv(x) - pv(y))[0] : tactica === 'fuerte' ? [...enPie].sort((x, y) => pv(y) - pv(x))[0] : enPie[ctx.azar(enPie.length) - 1];
  return ataqueMonstruo(ctx, m, ataques[ctx.azar(ataques.length) - 1], objetivo);
}

const NOMBRE_TIPO = { prueba: 'Prueba', salvacion: 'Salvación', ataque: 'Ataque', ataque_conjuro: 'Ataque de conjuro', muerte: 'Salvación de muerte' };

function bonoDeTirada(p: Personaje, t: Pick<TiradaPendiente, 'tipo' | 'habilidad' | 'caracteristica' | 'arma' | 'conjuro'>): {
  bono: number;
  nombre: string;
  dano?: string;
  tipoDano?: string;
} {
  if (t.tipo === 'muerte') return { bono: 0, nombre: 'salvación de muerte' };
  const h = calcular(p);
  if (t.tipo === 'prueba') {
    if (t.habilidad) return { bono: h.habilidades[t.habilidad].bono, nombre: habilidadPorId.get(t.habilidad)!.nombre };
    return { bono: h.mods[t.caracteristica as Car], nombre: NOMBRE_CAR[t.caracteristica as Car] };
  }
  if (t.tipo === 'salvacion') return { bono: h.salvaciones[t.caracteristica as Car].bono, nombre: `salvación de ${NOMBRE_CAR[t.caracteristica as Car]}` };
  if (t.tipo === 'ataque') {
    const a = (t.arma ? h.ataques.find((x) => x.id === t.arma) : h.ataques[0]) ?? falla(`${p.nombre} no tiene esa arma. Armas: ${h.ataques.map((x) => x.id).join(', ') || 'ninguna'}`);
    return { bono: a!.bono, nombre: `ataque con ${a!.nombre.toLowerCase()}`, dano: a!.dano, tipoDano: a!.tipoDano };
  }
  const c = conjuroPorId.get(t.conjuro!)!;
  const m = h.magia ?? falla(`${p.nombre} no lanza conjuros`);
  let dano = c.mecanica.dano;
  if (dano && c.nivel === 0 && p.nivel >= 5) dano = dano.replace(/^(\d+)d/, (_, n) => `${Number(n) * 2}d`);
  return { bono: m!.ataque, nombre: c.nombre, dano, tipoDano: c.mecanica.tipoDano };
}

/** Condiciones del objetivo de un ataque pedido (un monstruo en juego). */
const condicionesDeObjetivo = (ctx: Contexto, t: Pick<TiradaPendiente, 'objetivo'>) => (t.objetivo ? (ctx.estado.monstruos.find((m) => m.id === t.objetivo)?.condiciones ?? []) : []);

/** El modo con el que se tirará de verdad: lo que pidió el DM, las condiciones y la inspiración. */
export function modoDeTirada(ctx: Contexto, t: TiradaPendiente, usarInspiracion = false) {
  const pj = buscarPJ(ctx, t.personajeId);
  const inf = influencias(t.tipo as TipoTirada, pj.personaje.estado?.condiciones ?? [], condicionesDeObjetivo(ctx, t), t.caracteristica);
  if (usarInspiracion) inf.ventaja.push('✨ inspiración');
  if (t.ayuda) inf.ventaja.push(`🤝 ayuda de ${t.ayuda}`);
  return { ...combinarModo(t.modo as Modo, inf), fallaSola: inf.fallaSola };
}

/** Resuelve la tirada que pidió el DM cuando el jugador pulsa el botón. Devuelve el texto para la IA. */
export function resolverTirada(ctx: Contexto, t: TiradaPendiente, usarInspiracion = false): string {
  const pj = buscarPJ(ctx, t.personajeId);
  const p = pj.personaje;
  const info = bonoDeTirada(p, t);
  if (usarInspiracion) {
    const e = estadoPJ(p);
    if (!e.inspirado) falla(`${p.nombre} no tiene inspiración`);
    e.inspirado = false;
  }
  const { modo, razon, fallaSola } = modoDeTirada(ctx, t, usarInspiracion);
  const r = tirar({ cantidad: 1, caras: 20, modificador: info.bono, modo }, ctx.azar, true);
  const porque = [razon, fallaSola ? `falla sola por estar ${fallaSola}` : ''].filter(Boolean).join('; ');
  let texto: string;
  let exito: boolean | undefined;
  if (t.tipo === 'muerte') {
    texto = salvacionMuerte(pj, r.dados[0], sinMuerte(ctx));
    exito = r.dados[0] >= 10;
  } else if (t.tipo === 'ataque' || t.tipo === 'ataque_conjuro') {
    const m = buscarMonstruo(ctx, t.objetivo!);
    exito = !r.natural1 && (r.natural20 || r.total >= m.ca);
    texto = `${p.nombre} — ${info.nombre} contra ${m.nombre}: ${r.texto} vs CA ${m.ca} → ${r.natural20 ? '¡CRÍTICO!' : exito ? 'impacta' : 'falla'}.`;
    if (exito && info.dano) {
      const d = tirarFormula(info.dano, ctx.azar, r.natural20);
      texto += ` Daño ${info.dano}${r.natural20 ? ' (dados dobles)' : ''}: ${d.texto} ${info.tipoDano ?? ''}. ${danarMonstruo(m, d.total)}`;
    } else if (exito) texto += ' (sin daño automático: describe el efecto)';
  } else {
    exito = !fallaSola && r.total >= (t.cd ?? 10);
    texto = `${p.nombre} — ${info.nombre} (CD ${t.cd}): ${r.texto} → ${exito ? 'ÉXITO' : 'FALLO'}${r.natural20 ? ' (20 natural)' : r.natural1 ? ' (1 natural)' : ''}.`;
    if (t.concentracion) {
      const e = estadoPJ(p);
      const conjuro = e.concentracion ? nombreConjuro(e.concentracion) : 'su conjuro';
      if (!exito) e.concentracion = undefined;
      texto += exito ? ` Mantiene la concentración en ${conjuro}.` : ` Pierde la concentración: ${conjuro} termina.`;
      if (!exito) ctx.publicar({ tipo: 'sistema', autor: 'DM', texto: `🧠 ${p.nombre} pierde la concentración: ${conjuro} termina.` });
    } else if (!exito && t.riesgo) texto += ` Riesgo anunciado, cúmplelo: ${t.riesgo}.`;
  }
  if (porque) texto += ` (${porque})`;
  ctx.publicar({
    tipo: 'tirada',
    autor: p.nombre,
    autorId: pj.jugadorId,
    texto,
    tirada: { ...r, etiqueta: t.etiqueta.replace(/^Tira /, ''), cd: t.cd, exito, ...(porque ? { razon: porque } : {}) },
  });
  ctx.estado.tiradasPendientes = ctx.estado.tiradasPendientes.filter((x) => x.id !== t.id);
  ctx.estado.resultados.push(texto);
  return texto;
}

/* ---------- El tiempo pasa: condiciones que se quitan solas ---------- */

const HASTA = { fin_combate: 'hasta el fin del combate', descanso_corto: 'hasta un descanso', descanso_largo: 'hasta un descanso largo' } as const;

/** Quita una condición a quien la tenga (personaje o monstruo). */
function quitarCondicionDe(ctx: Contexto, objetivo: string, condicion: string) {
  const pj = ctx.personajes.find((p) => p.id === objetivo);
  if (pj?.personaje.estado) pj.personaje.estado.condiciones = pj.personaje.estado.condiciones.filter((c) => c !== condicion);
  const m = ctx.estado.monstruos.find((x) => x.id === objetivo);
  if (m) m.condiciones = m.condiciones.filter((c) => c !== condicion);
}

/** Quita las condiciones con duración que cumplan la condición dada, avisando a la mesa. */
function vencerDuraciones(ctx: Contexto, vence: (d: EstadoJuego['duraciones'][number]) => boolean) {
  const vencidas = ctx.estado.duraciones.filter(vence);
  if (!vencidas.length) return;
  ctx.estado.duraciones = ctx.estado.duraciones.filter((d) => !vence(d));
  for (const d of vencidas) quitarCondicionDe(ctx, d.objetivo, d.condicion);
  ctx.publicar({ tipo: 'sistema', autor: 'DM', texto: `⏳ Se pasó el efecto: ${vencidas.map((d) => `${d.nombre} ya no está ${d.condicion}`).join(', ')}.` });
}

/** Pasan rondas (en combate, 1 por ronda; fuera de combate, cada turno del DM cuenta como 10). */
export function pasarRondas(ctx: Contexto, rondas: number) {
  for (const d of ctx.estado.duraciones) if (d.rondas) d.rondas -= rondas;
  vencerDuraciones(ctx, (d) => d.rondas !== undefined && d.rondas <= 0);
}

/** Al empezar su turno, quien está derribado se levanta (si puede moverse). */
function levantarse(ctx: Contexto, id: string): string {
  const pj = ctx.personajes.find((p) => p.id === id)?.personaje;
  const m = ctx.estado.monstruos.find((x) => x.id === id);
  const conds = pj?.estado?.condiciones ?? m?.condiciones ?? [];
  if (!conds.includes('derribado') || conds.some((c) => ['inconsciente', 'paralizado', 'aturdido', 'petrificado', 'apresado', 'agarrado', 'muerto'].includes(c))) return '';
  if ((pj?.estado?.pv ?? m?.pv ?? 1) <= 0) return '';
  quitarCondicionDe(ctx, id, 'derribado');
  ctx.estado.duraciones = ctx.estado.duraciones.filter((d) => !(d.objetivo === id && d.condicion === 'derribado'));
  const nombre = pj?.nombre ?? m!.nombre;
  ctx.publicar({ tipo: 'sistema', autor: 'DM', texto: `🧍 ${nombre} se levanta.` });
  return ` (${nombre} se levantó: ya no está derribado.)`;
}

/* ---------- Inventario ---------- */

/** Mete un objeto al inventario (junta los iguales). Devuelve cuántos tiene ahora. */
export function agregarObjeto(p: Personaje, o: { nombre: string; cantidad: number; descripcion?: string; imagen?: string }): number {
  const n = normalizar(o.nombre);
  const idCatalogo = [...armaPorId.keys(), ...armaduraPorId.keys(), ...objetoPorId.keys()].find((id) => id === o.nombre || normalizar(nombreObjeto(id)!) === n);
  const ya = p.equipo.find((x) => (idCatalogo ? x.id === idCatalogo : normalizar(x.nombre) === n));
  if (ya) {
    ya.cantidad += o.cantidad;
    return ya.cantidad;
  }
  p.equipo.push({
    id: idCatalogo ?? `x-${n.replace(/[^a-z0-9]+/g, '-').slice(0, 50)}`,
    nombre: idCatalogo ? nombreObjeto(idCatalogo)! : o.nombre,
    cantidad: o.cantidad,
    ...(o.descripcion ? { descripcion: o.descripcion } : {}),
    ...(o.imagen ? { imagen: o.imagen } : {}),
  });
  return o.cantidad;
}

/* ---------- Relojes de amenaza ---------- */

/** Avanza (o retrocede) un reloj. Si se llena, avisa a la mesa y le dice al DM que lo haga pasar. */
export function moverReloj(ctx: Contexto, r: EstadoJuego['relojes'][number], pasos: number): string {
  const antes = r.actual;
  r.actual = Math.max(0, Math.min(r.total, r.actual + pasos));
  if (r.actual >= r.total && antes < r.total) {
    ctx.publicar({ tipo: 'sistema', autor: 'DM', texto: `⏰ ¡${r.nombre}! El reloj se llenó.` });
    return `El reloj «${r.nombre}» se llenó (${r.total}/${r.total}): haz que pase ahora y luego quítalo.`;
  }
  return `Reloj «${r.nombre}»: ${r.actual}/${r.total}.`;
}

/* ---------- Definición de herramientas ---------- */

const Nombre = z.string().trim().min(1).max(60);
const CarZ = z.enum(CARS as [Car, ...Car[]]);
const Modo = z.enum(['normal', 'ventaja', 'desventaja']).default('normal');
const Dados = z.string().max(30).regex(/^[\dd+\-−\s]+$/i, 'Usa una fórmula como 2d6+3');

interface Herramienta<T extends z.ZodType> {
  nombre: string;
  descripcion: string;
  esquema: T;
  aplicar: (ctx: Contexto, a: z.infer<T>) => string;
}
const h = <T extends z.ZodType>(x: Herramienta<T>) => x as unknown as Herramienta<z.ZodType>;


export const HERRAMIENTAS: Herramienta<z.ZodType>[] = [
  h({
    nombre: 'pedir_tirada',
    descripcion:
      'Pide a UN jugador que tire (prueba de habilidad o característica, salvación, ataque con arma o ataque de conjuro). El servidor calcula el bono y el resultado. Después de pedirla, termina tu narración sin contar el desenlace: recibirás el resultado real.',
    esquema: z.object({
      personaje: Nombre,
      tipo: z.enum(['prueba', 'salvacion', 'ataque', 'ataque_conjuro']),
      habilidad: z.enum(HABILIDADES.map((x) => x.id) as [string, ...string[]]).optional().describe('Para pruebas de habilidad'),
      caracteristica: CarZ.optional().describe('Para salvaciones o pruebas sin habilidad'),
      arma: z.string().max(40).optional().describe('id del arma del personaje (opcional; por defecto la primera)'),
      conjuro: z.string().max(60).optional().describe('id del conjuro para ataque_conjuro'),
      objetivo: z.string().max(40).optional().describe('id del monstruo atacado (m1, m2…)'),
      cd: z.number().int().min(1).max(30).optional().describe('Dificultad: 10 fácil, 15 media, 20 difícil'),
      modo: Modo,
      motivo: z.string().trim().min(1).max(120),
      riesgo: z.string().trim().max(140).optional().describe('Obligatorio en pruebas y salvaciones: qué pasa si falla, en pocas palabras («cae al río», «los guardias lo ven»)'),
    }),
    aplicar(ctx, a) {
      const pj = buscarPJ(ctx, a.personaje);
      const jugador = jugadorDe(ctx, pj);
      if (jugador?.ausente) falla(`${pj.personaje.nombre} está ausente (en segundo plano): no le pidas tiradas.`);
      if (pj.personaje.estado?.pv === 0) falla(`${pj.personaje.nombre} está a 0 PG e inconsciente: no puede actuar.`);
      if (ctx.estado.tiradasPendientes.some((t) => t.personajeId === pj.id)) falla(`${pj.personaje.nombre} ya tiene una tirada pendiente.`);
      if ((a.tipo === 'prueba' && !a.habilidad && !a.caracteristica) || (a.tipo === 'salvacion' && !a.caracteristica))
        falla(a.tipo === 'prueba' ? 'Indica habilidad o característica' : 'Indica la característica de la salvación');
      if ((a.tipo === 'prueba' || a.tipo === 'salvacion') && !a.cd) falla('Indica la CD');
      if ((a.tipo === 'prueba' || a.tipo === 'salvacion') && !a.riesgo) falla('Indica el riesgo: qué pasa si falla (en pocas palabras). Los jugadores deben saberlo antes de tirar.');
      if (a.tipo === 'ataque' || a.tipo === 'ataque_conjuro') {
        if (!a.objetivo) falla('Indica el objetivo (id del monstruo)');
        const m = buscarMonstruo(ctx, a.objetivo!);
        if (m.pv <= 0) falla(`${m.nombre} ya está fuera de combate`);
        a.objetivo = m.id;
      }
      if (a.tipo === 'ataque_conjuro') {
        const p = pj.personaje;
        if (!a.conjuro || ![...p.trucos, ...p.conjuros].includes(a.conjuro)) falla(`${p.nombre} no conoce ese conjuro. Conoce: ${[...p.trucos, ...p.conjuros].join(', ')}`);
      }
      const base = { tipo: a.tipo, habilidad: a.habilidad, caracteristica: a.caracteristica, arma: a.arma, conjuro: a.conjuro };
      const info = bonoDeTirada(pj.personaje, base);
      const etiqueta = `Tira ${info.nombre.charAt(0).toUpperCase()}${info.nombre.slice(1)}`;
      const t: TiradaPendiente = {
        id: `t-${randomUUID().slice(0, 8)}`,
        personajeId: pj.id,
        jugadorId: pj.jugadorId,
        nombre: pj.personaje.nombre,
        ...base,
        objetivo: a.objetivo,
        cd: a.cd,
        modo: a.modo,
        motivo: a.motivo,
        etiqueta,
        bono: info.bono,
        ...(a.riesgo ? { riesgo: a.riesgo } : {}),
      };
      ctx.estado.tiradasPendientes.push(t);
      const { modo, razon } = modoDeTirada(ctx, t);
      ctx.publicar({
        tipo: 'sistema',
        autor: 'DM',
        texto: `🎲 El DM pide a ${pj.personaje.nombre}: ${info.nombre} (${conSigno(info.bono)})${a.cd ? `, CD ${a.cd}` : ''}${modo !== 'normal' ? `, con ${modo}${razon ? ` (${razon})` : ''}` : ''}.${a.riesgo ? ` ⚠️ Si falla: ${a.riesgo}.` : ''}`,
      });
      return `Tirada pedida a ${pj.personaje.nombre} (${NOMBRE_TIPO[a.tipo]}: ${info.nombre}). Termina tu narración sin contar el resultado: el servidor te lo dará.`;
    },
  }),

  h({
    nombre: 'tirar_dm',
    descripcion:
      'Tirada del DM hecha por el servidor. tipo "ataque": un monstruo ataca a un personaje con una de sus acciones (el servidor tira ataque y daño y aplica el daño). tipo "salvacion": un monstruo hace una salvación. tipo "libre": cualquier tirada (puede ser secreta).',
    esquema: z.object({
      tipo: z.enum(['ataque', 'salvacion', 'libre']),
      monstruo: z.string().max(40).optional().describe('id del monstruo (m1…)'),
      accion: z.string().max(60).optional().describe('Nombre de la acción de ataque del monstruo, p. ej. "Cimitarra"'),
      objetivo: z.string().max(60).optional().describe('Personaje atacado'),
      caracteristica: CarZ.optional(),
      cd: z.number().int().min(1).max(30).optional(),
      dados: Dados.optional().describe('Para tirada libre, p. ej. "1d20+2"'),
      modo: Modo,
      motivo: z.string().max(120).default(''),
      secreta: z.boolean().default(false),
    }),
    aplicar(ctx, a) {
      if (a.tipo === 'ataque') {
        if (!a.monstruo || !a.accion || !a.objetivo) falla('Para un ataque indica monstruo, accion y objetivo');
        const m = buscarMonstruo(ctx, a.monstruo!);
        if (m.pv <= 0) falla(`${m.nombre} está fuera de combate`);
        const ficha = monstruoPorId.get(m.monstruoId)!;
        const accion = ficha.acciones.find((x) => normalizar(x.nombre).startsWith(normalizar(a.accion!)));
        if (!accion?.ataque) falla(`${m.nombre} no tiene un ataque «${a.accion}». Ataques: ${ficha.acciones.filter((x) => x.ataque).map((x) => x.nombre).join(', ')}`);
        const pj = buscarPJ(ctx, a.objetivo!);
        return ataqueMonstruo(ctx, m, accion as AccionAtaque, pj, a.modo);
      }
      if (a.tipo === 'salvacion') {
        if (!a.monstruo || !a.caracteristica || !a.cd) falla('Para una salvación indica monstruo, caracteristica y cd');
        const m = buscarMonstruo(ctx, a.monstruo!);
        const ficha = monstruoPorId.get(m.monstruoId)!;
        const bono = modificador(ficha.caracteristicas[a.caracteristica!]);
        const inf = influencias('salvacion', m.condiciones, [], a.caracteristica);
        const { modo, razon } = combinarModo(a.modo, inf);
        const r = tirar({ cantidad: 1, caras: 20, modificador: bono, modo }, ctx.azar, true);
        const exito = !inf.fallaSola && r.total >= a.cd!;
        const porque = [razon, inf.fallaSola ? `falla sola por estar ${inf.fallaSola}` : ''].filter(Boolean).join('; ');
        const texto = `${m.nombre} — salvación de ${NOMBRE_CAR[a.caracteristica!]} (CD ${a.cd}): ${r.texto} → ${exito ? 'ÉXITO' : 'FALLO'}.${porque ? ` (${porque})` : ''}`;
        ctx.publicar({ tipo: 'tirada', autor: m.nombre, texto, tirada: { ...r, etiqueta: `Salvación de ${NOMBRE_CAR[a.caracteristica!]}`, cd: a.cd, exito, ...(porque ? { razon: porque } : {}) } });
        return texto;
      }
      if (!a.dados) falla('Para una tirada libre indica dados, p. ej. "1d20+3"');
      let r: { total: number; texto: string };
      try {
        r = tirarFormula(a.dados!, ctx.azar);
      } catch (e) {
        return falla((e as Error).message);
      }
      const texto = `${a.motivo || 'Tirada del DM'}: ${a.dados} → ${r.texto}`;
      if (!a.secreta) ctx.publicar({ tipo: 'sistema', autor: 'DM', texto: `🎲 ${texto}` });
      return `${texto}${a.secreta ? ' (secreta: los jugadores no la ven)' : ''}`;
    },
  }),

  h({
    nombre: 'aplicar_dano',
    descripcion: 'Aplica daño a un personaje o monstruo. Usa "dados" para que el servidor tire el daño (trampas, conjuros, caídas). "cantidad" solo para cantidades fijas que no dependen de dados.',
    esquema: z.object({
      objetivo: Nombre,
      dados: Dados.optional(),
      cantidad: z.number().int().min(1).max(200).optional(),
      mitad: z.boolean().default(false).describe('true si superó una salvación que reduce el daño a la mitad'),
      tipoDano: z.string().max(20).default(''),
      motivo: z.string().max(120).default(''),
    }),
    aplicar(ctx, a) {
      if ((a.dados ? 1 : 0) + (a.cantidad ? 1 : 0) !== 1) falla('Indica dados o cantidad (solo uno)');
      let total = a.cantidad ?? 0;
      let detalle = `${total}`;
      if (a.dados) {
        try {
          const r = tirarFormula(a.dados, ctx.azar);
          total = r.total;
          detalle = `${a.dados}: ${r.texto}`;
        } catch (e) {
          falla((e as Error).message);
        }
      }
      if (a.mitad) total = Math.floor(total / 2);
      const o = buscarObjetivo(ctx, a.objetivo);
      const avisos: string[] = [];
      const res = o.tipo === 'pj' ? danarPJConEfectos(ctx, o.pj, total, false, avisos) : danarMonstruo(o.m, total);
      ctx.publicar({ tipo: 'sistema', autor: 'DM', texto: `💥 ${a.motivo ? `${a.motivo}: ` : ''}${detalle}${a.mitad ? ' (mitad)' : ''} ${a.tipoDano}. ${res}` });
      for (const t of avisos) ctx.publicar({ tipo: 'sistema', autor: 'DM', texto: t });
      return [res, ...avisos].join(' ');
    },
  }),

  h({
    nombre: 'curar',
    descripcion: 'Cura a un personaje o monstruo. Usa "dados" para curaciones con dados (conjuros, pociones: p. ej. "1d8+3"). "cantidad" para curaciones fijas.',
    esquema: z.object({
      objetivo: Nombre,
      dados: Dados.optional(),
      cantidad: z.number().int().min(1).max(200).optional(),
      temporales: z.boolean().default(false).describe('true si son puntos de golpe temporales'),
      revivir: z.boolean().default(false).describe('true solo con magia que devuelve la vida (p. ej. Revivir)'),
      motivo: z.string().max(120).default(''),
    }),
    aplicar(ctx, a) {
      if ((a.dados ? 1 : 0) + (a.cantidad ? 1 : 0) !== 1) falla('Indica dados o cantidad (solo uno)');
      let total = a.cantidad ?? 0;
      if (a.dados) {
        try {
          total = tirarFormula(a.dados, ctx.azar).total;
        } catch (e) {
          falla((e as Error).message);
        }
      }
      const o = buscarObjetivo(ctx, a.objetivo);
      let res: string;
      if (o.tipo === 'monstruo') {
        o.m.pv = Math.min(o.m.pvMax, o.m.pv + total);
        o.m.condiciones = o.m.condiciones.filter((c) => c !== 'muerto');
        res = `${o.m.nombre} recupera ${total} PG: PV ${o.m.pv}/${o.m.pvMax}.`;
      } else if (a.temporales) {
        const e = estadoPJ(o.pj.personaje);
        e.pvTemp = Math.max(e.pvTemp, total);
        res = `${o.pj.personaje.nombre} tiene ${e.pvTemp} PG temporales.`;
      } else res = curarPJ(o.pj, total, a.revivir);
      ctx.publicar({ tipo: 'sistema', autor: 'DM', texto: `💚 ${a.motivo ? `${a.motivo}: ` : ''}${a.dados ? `${a.dados} → ` : ''}${res}` });
      return res;
    },
  }),

  h({
    nombre: 'poner_condicion',
    descripcion:
      'Pone una condición (estado) a un personaje o monstruo. Si dura un tiempo conocido, indícalo y el servidor la quitará sola: "rondas" (1 minuto = 10 rondas) o "hasta" (fin_combate, descanso_corto, descanso_largo). «derribado» se quita solo cuando le toca su turno (se levanta).',
    esquema: z.object({
      objetivo: Nombre,
      condicion: z.enum(CONDICIONES),
      rondas: z.number().int().min(1).max(600).optional(),
      hasta: z.enum(['fin_combate', 'descanso_corto', 'descanso_largo']).optional(),
    }),
    aplicar(ctx, a) {
      const o = buscarObjetivo(ctx, a.objetivo);
      const lista = o.tipo === 'pj' ? estadoPJ(o.pj.personaje).condiciones : o.m.condiciones;
      if (!lista.includes(a.condicion)) lista.push(a.condicion);
      const nombre = o.tipo === 'pj' ? o.pj.personaje.nombre : o.m.nombre;
      const id = o.tipo === 'pj' ? o.pj.id : o.m.id;
      ctx.estado.duraciones = ctx.estado.duraciones.filter((d) => !(d.objetivo === id && d.condicion === a.condicion));
      if (a.rondas || a.hasta) ctx.estado.duraciones.push({ objetivo: id, nombre, condicion: a.condicion, ...(a.rondas ? { rondas: a.rondas } : {}), ...(a.hasta ? { hasta: a.hasta } : {}) });
      const cuanto = a.rondas ? ` durante ${a.rondas >= 10 && a.rondas % 10 === 0 ? `${a.rondas / 10} min` : `${a.rondas} ${a.rondas === 1 ? 'ronda' : 'rondas'}`}` : a.hasta ? ` ${HASTA[a.hasta]}` : '';
      ctx.publicar({ tipo: 'sistema', autor: 'DM', texto: `⚠️ ${nombre} queda ${a.condicion}${cuanto}.` });
      return `${nombre}: ${lista.join(', ')}${cuanto ? ` (se quitará sola${cuanto})` : ''}`;
    },
  }),

  h({
    nombre: 'quitar_condicion',
    descripcion: 'Quita una condición a un personaje o monstruo.',
    esquema: z.object({ objetivo: Nombre, condicion: z.enum(CONDICIONES) }),
    aplicar(ctx, a) {
      const o = buscarObjetivo(ctx, a.objetivo);
      const nombre = o.tipo === 'pj' ? o.pj.personaje.nombre : o.m.nombre;
      const lista = o.tipo === 'pj' ? estadoPJ(o.pj.personaje).condiciones : o.m.condiciones;
      if (!lista.includes(a.condicion)) falla(`${nombre} no está ${a.condicion}`);
      if (a.condicion === 'inconsciente' && o.tipo === 'pj' && (o.pj.personaje.estado?.pv ?? 0) === 0)
        falla(`${nombre} está a 0 PG: para despertarlo hay que curarlo`);
      const nueva = lista.filter((c) => c !== a.condicion);
      if (o.tipo === 'pj') estadoPJ(o.pj.personaje).condiciones = nueva;
      else o.m.condiciones = nueva;
      const id = o.tipo === 'pj' ? o.pj.id : o.m.id;
      ctx.estado.duraciones = ctx.estado.duraciones.filter((d) => !(d.objetivo === id && d.condicion === a.condicion));
      ctx.publicar({ tipo: 'sistema', autor: 'DM', texto: `✅ ${nombre} ya no está ${a.condicion}.` });
      return `${nombre}: ${nueva.join(', ') || 'sin condiciones'}`;
    },
  }),

  h({
    nombre: 'dar_objeto',
    descripcion: 'Da un objeto a un personaje (tesoros, objetos encontrados o comprados).',
    esquema: z.object({
      personaje: Nombre,
      nombre: z.string().trim().min(1).max(60),
      cantidad: z.number().int().min(1).max(100).default(1),
      descripcion: z.string().max(300).optional(),
      imagen: z.string().max(40).optional().describe('id de una imagen de la biblioteca que muestre el objeto'),
    }),
    aplicar(ctx, a) {
      const pj = buscarPJ(ctx, a.personaje);
      if (a.imagen && !ctx.imagenes.some((i) => i.id === a.imagen)) falla(`No existe la imagen ${a.imagen}`);
      const total = agregarObjeto(pj.personaje, a);
      ctx.publicar({ tipo: 'sistema', autor: 'DM', texto: `🎁 ${pj.personaje.nombre} obtiene ${a.cantidad > 1 ? `${a.cantidad} × ` : ''}${a.nombre}.` });
      return `${pj.personaje.nombre} ahora tiene ${a.nombre} (×${total}).`;
    },
  }),

  h({
    nombre: 'quitar_objeto',
    descripcion: 'Quita un objeto del inventario de un personaje (se gasta, se pierde, se entrega).',
    esquema: z.object({ personaje: Nombre, nombre: z.string().trim().min(1).max(60), cantidad: z.number().int().min(1).max(100).default(1) }),
    aplicar(ctx, a) {
      const pj = buscarPJ(ctx, a.personaje);
      const n = normalizar(a.nombre);
      const i = pj.personaje.equipo.findIndex((o) => o.id === a.nombre || normalizar(o.nombre) === n);
      if (i < 0) falla(`${pj.personaje.nombre} no tiene «${a.nombre}». Tiene: ${pj.personaje.equipo.map((o) => o.nombre).join(', ')}`);
      const o = pj.personaje.equipo[i];
      if (o.cantidad < a.cantidad) falla(`${pj.personaje.nombre} solo tiene ${o.cantidad} de «${o.nombre}»`);
      o.cantidad -= a.cantidad;
      if (o.cantidad === 0) pj.personaje.equipo.splice(i, 1);
      ctx.publicar({ tipo: 'sistema', autor: 'DM', texto: `📦 ${pj.personaje.nombre} pierde ${a.cantidad > 1 ? `${a.cantidad} × ` : ''}${o.nombre}.` });
      return `Hecho. Le quedan ${o.cantidad}.`;
    },
  }),

  h({
    nombre: 'dar_oro',
    descripcion: 'Suma (o resta, con cantidad negativa) monedas de oro a un personaje, o al grupo repartido en partes iguales.',
    esquema: z.object({ personaje: z.string().max(60).optional().describe('Omitir para repartir entre todo el grupo'), cantidad: z.number().int().min(-10000).max(10000) }),
    aplicar(ctx, a) {
      if (a.cantidad === 0) falla('La cantidad no puede ser 0');
      const destino = a.personaje ? [buscarPJ(ctx, a.personaje)] : ctx.personajes.filter((p) => !jugadorDe(ctx, p)?.ausente);
      if (!destino.length) falla('No hay personajes para repartir');
      const parte = a.personaje ? a.cantidad : Math.trunc(a.cantidad / destino.length);
      // Lo que no se puede dividir parejo (solo al repartir ganancias) va a los primeros, una moneda a cada uno.
      const sobra = a.personaje || a.cantidad < 0 ? 0 : a.cantidad - parte * destino.length;
      if (parte === 0 && !sobra) falla('No alcanza para repartir');
      for (const pj of destino) if (pj.personaje.oro + parte < 0) falla(`${pj.personaje.nombre} solo tiene ${pj.personaje.oro} po`);
      destino.forEach((pj, i) => (pj.personaje.oro += parte + (i < sobra ? 1 : 0)));
      const texto = destino.map((p) => `${p.personaje.nombre}: ${p.personaje.oro} po`).join(', ');
      const extra = sobra ? ` (sobraron ${sobra}: +1 para ${destino.slice(0, sobra).map((p) => p.personaje.nombre).join(', ')})` : '';
      ctx.publicar({ tipo: 'sistema', autor: 'DM', texto: `🪙 ${parte > 0 ? '+' : ''}${parte} po ${destino.length > 1 ? 'para cada uno' : `para ${destino[0].personaje.nombre}`}${extra}.` });
      return texto;
    },
  }),

  h({
    nombre: 'iniciar_combate',
    descripcion: 'Empieza un combate (o añade refuerzos): crea monstruos del catálogo y el servidor tira la iniciativa de todos.',
    esquema: z.object({
      monstruos: z
        .array(
          z.object({
            id: z.string().max(40).describe('id del catálogo, p. ej. "goblin"'),
            cantidad: z.number().int().min(1).max(8).default(1),
            nombre: z.string().max(40).optional(),
            tactica: z.enum(['azar', 'debil', 'fuerte']).optional().describe('A quién atacan en su turno automático: azar, debil (el de menos PV) o fuerte'),
            manual: z.boolean().default(false).describe('true si tú decides sus turnos (hablan, huyen, usan poderes especiales)'),
          }),
        )
        .min(1)
        .max(6),
    }),
    aplicar(ctx, a) {
      const e = ctx.estado;
      const nuevos: MonstruoEnJuego[] = [];
      for (const g of a.monstruos) {
        const ficha = monstruoPorId.get(g.id) ?? falla(`No existe el monstruo «${g.id}» en el catálogo. Usa uno de: ${[...monstruoPorId.keys()].join(', ')}`);
        for (let i = 1; i <= g.cantidad; i++) {
          nuevos.push({
            id: `m${e.siguienteMonstruo++}`,
            monstruoId: ficha!.id,
            nombre: `${g.nombre ?? ficha!.nombre}${g.cantidad > 1 ? ` ${i}` : ''}`,
            pv: ficha!.pv,
            pvMax: ficha!.pv,
            ca: ficha!.ca,
            condiciones: [],
            ...(g.tactica ? { tactica: g.tactica } : {}),
            ...(g.manual ? { manual: true } : {}),
          });
        }
      }
      e.monstruos.push(...nuevos);
      const ini = (mod: number) => ctx.azar(20) + mod;
      const entradas = nuevos.map((m) => ({ id: m.id, tipo: 'monstruo' as const, nombre: m.nombre, iniciativa: ini(modificador(monstruoPorId.get(m.monstruoId)!.caracteristicas.des)) }));
      if (!e.combate) {
        const pjs = ctx.personajes
          .filter((p) => !jugadorDe(ctx, p)?.ausente)
          .map((p) => ({ id: p.id, tipo: 'pj' as const, nombre: p.personaje.nombre, iniciativa: ini(calcular(p.personaje).iniciativa) }));
        const orden = [...pjs, ...entradas].sort((x, y) => y.iniciativa - x.iniciativa || (x.tipo === 'pj' ? -1 : 1));
        e.combate = { ronda: 1, turno: 0, orden };
      } else {
        const actual = e.combate.orden[e.combate.turno];
        e.combate.orden = [...e.combate.orden, ...entradas].sort((x, y) => y.iniciativa - x.iniciativa || (x.tipo === 'pj' ? -1 : 1));
        e.combate.turno = e.combate.orden.indexOf(actual);
      }
      const orden = e.combate.orden.map((x) => `${x.nombre} (${x.iniciativa})`).join(' → ');
      ctx.publicar({ tipo: 'sistema', autor: 'DM', texto: `⚔️ ¡Combate! Iniciativa: ${orden}` });
      return `Combate en marcha. Orden: ${orden}. Turno de ${e.combate.orden[e.combate.turno].nombre}. Monstruos: ${nuevos.map((m) => `${m.id}=${m.nombre} (CA ${m.ca}, PV ${m.pv})`).join(', ')}.`;
    },
  }),

  h({
    nombre: 'terminar_combate',
    descripcion: 'Termina el combate (enemigos derrotados, huida o rendición). Retira a los monstruos de la escena.',
    esquema: z.object({ motivo: z.string().max(120).default('') }),
    aplicar(ctx, a) {
      if (!ctx.estado.combate) falla('No hay combate en curso');
      ctx.estado.combate = null;
      ctx.estado.monstruos = [];
      ctx.estado.tiradasPendientes = ctx.estado.tiradasPendientes.filter((t) => t.tipo !== 'ataque' && t.tipo !== 'ataque_conjuro');
      ctx.publicar({ tipo: 'sistema', autor: 'DM', texto: `🏳️ Fin del combate.${a.motivo ? ` ${a.motivo}` : ''}` });
      vencerDuraciones(ctx, (d) => d.hasta === 'fin_combate');
      return 'Combate terminado.';
    },
  }),

  h({
    nombre: 'siguiente_turno',
    descripcion:
      'Avanza al siguiente en el orden de iniciativa (salta a los derrotados y ausentes). Los turnos de los monstruos los resuelve el servidor solo (atacan con sus armas) hasta que le toque a un personaje; tú solo narras lo que pasó. Con automatico:false se detiene en el monstruo para que lo resuelvas tú (huir, hablar, un poder especial).',
    esquema: z.object({ automatico: z.boolean().default(true) }),
    aplicar(ctx, a) {
      const c = ctx.estado.combate ?? falla('No hay combate en curso');
      const vivo = (x: (typeof c.orden)[number]) => {
        if (x.tipo === 'monstruo') return (ctx.estado.monstruos.find((m) => m.id === x.id)?.pv ?? 0) > 0;
        const pj = ctx.personajes.find((p) => p.id === x.id);
        return !!pj && !jugadorDe(ctx, pj)?.ausente;
      };
      if (!c!.orden.some(vivo)) falla('No queda nadie en pie en el combate: termínalo');
      const avanzar = () => {
        do {
          c!.turno++;
          if (c!.turno >= c!.orden.length) {
            c!.turno = 0;
            c!.ronda++;
            pasarRondas(ctx, 1);
          }
        } while (!vivo(c!.orden[c!.turno]));
        return c!.orden[c!.turno];
      };
      // Los monstruos actúan solos hasta que le toque a un personaje (o a uno que maneja el DM).
      const hechos: string[] = [];
      const hayPJ = c!.orden.some((x) => x.tipo === 'pj' && vivo(x));
      let x = avanzar();
      let avisoLevanta = levantarse(ctx, x.id);
      for (let i = 0; hayPJ && a.automatico && x.tipo === 'monstruo' && i < c!.orden.length * 3; i++) {
        const m = ctx.estado.monstruos.find((y) => y.id === x.id)!;
        if (m.manual) break;
        hechos.push(`${turnoMonstruo(ctx, m)}${avisoLevanta}`);
        x = avanzar();
        avisoLevanta = levantarse(ctx, x.id);
      }
      const previo = hechos.length ? `Turnos de monstruos (ya resueltos por el servidor; nárralos en pocas palabras): ${hechos.join(' | ')}\n` : '';
      if (x.tipo === 'pj') {
        const pj = ctx.personajes.find((p) => p.id === x.id)!;
        if (pj.personaje.estado?.condiciones.includes('muerto')) return `${previo}Ronda ${c!.ronda}. Turno de ${x.nombre}, que está muerto: usa siguiente_turno otra vez.`;
        if (necesitaSalvarMuerte(pj.personaje)) {
          if (!ctx.estado.tiradasPendientes.some((t) => t.personajeId === pj.id))
            ctx.estado.tiradasPendientes.push({
              id: `t-${randomUUID().slice(0, 8)}`,
              personajeId: pj.id,
              jugadorId: pj.jugadorId,
              nombre: pj.personaje.nombre,
              tipo: 'muerte',
              modo: 'normal',
              motivo: 'está a 0 PG',
              etiqueta: 'Tira salvación de muerte',
              bono: 0,
            });
          ctx.publicar({ tipo: 'sistema', autor: 'DM', texto: `💀 ${x.nombre} está a 0 PG: debe tirar una salvación de muerte.` });
          return `${previo}Ronda ${c!.ronda}. Turno de ${x.nombre}: está a 0 PG y el servidor le pidió una salvación de muerte. Termina tu narración con tensión y espera el resultado.`;
        }
        if (pj.personaje.estado?.pv === 0) return `${previo}Ronda ${c!.ronda}. Turno de ${x.nombre}, inconsciente pero estable: no puede actuar, usa siguiente_turno.`;
      }
      const quien = x.tipo === 'pj' ? `${x.nombre} (personaje: espera su acción)` : `${x.nombre} [${x.id}] (monstruo: resuélvelo tú)`;
      return `${previo}Ronda ${c!.ronda}. Turno de ${quien}.${avisoLevanta}`;
    },
  }),

  h({
    nombre: 'mostrar_imagen',
    descripcion: 'Muestra a todos una imagen de la biblioteca por su id (un mapa, un lugar, un PNJ, un tesoro). Si era secreta, queda revelada.',
    esquema: z.object({ id: z.string().max(40) }),
    aplicar(ctx, a) {
      const img = ctx.imagenes.find((i) => i.id === a.id) ?? falla(ctx.imagenes.length ? `No existe la imagen ${a.id}` : 'La biblioteca está vacía: usa pedir_imagen');
      ctx.estado.escena.imagenId = img!.id;
      if (img!.secreta) {
        ctx.revelar?.(img!.id);
        img!.secreta = false;
        ctx.publicar({ tipo: 'sistema', autor: 'DM', texto: `🖼️ Se revela «${img!.nombre}».` });
      }
      return `Mostrando «${img!.nombre}» a todos.`;
    },
  }),

  h({
    nombre: 'pedir_imagen',
    descripcion: 'Sugiere al grupo subir una imagen que vendría bien (un mapa, un personaje, un lugar). No bloquea el juego.',
    esquema: z.object({ tipo: z.enum(['personaje', 'mapa', 'objeto', 'lugar', 'criatura']), descripcion: z.string().trim().min(1).max(160) }),
    aplicar(ctx, a) {
      ctx.publicar({ tipo: 'sistema', autor: 'DM', texto: `🖼️ Al DM le vendría bien una imagen (${a.tipo}): ${a.descripcion}. Si tienen una, súbanla a la biblioteca.` });
      return 'Sugerencia enviada.';
    },
  }),

  h({
    nombre: 'cambiar_escena',
    descripcion: 'Cambia el lugar actual, el objetivo del grupo y opcionalmente la imagen o mapa de la escena.',
    esquema: z.object({ lugar: z.string().trim().min(1).max(80), objetivo: z.string().max(160).default(''), imagen: z.string().max(40).optional() }),
    aplicar(ctx, a) {
      if (a.imagen && !ctx.imagenes.some((i) => i.id === a.imagen)) falla(`No existe la imagen ${a.imagen}`);
      const fondoId = ctx.estado.escena.fondoId;
      ctx.estado.escena = { lugar: a.lugar, objetivo: a.objetivo, ...(a.imagen ? { imagenId: a.imagen } : {}), ...(fondoId ? { fondoId } : {}) };
      return `Escena: ${a.lugar}.`;
    },
  }),

  h({
    nombre: 'anotar_diario',
    descripcion: 'Guarda en el diario del grupo una pista, un personaje importante o una misión.',
    esquema: z.object({ tipo: z.enum(['pista', 'personaje', 'mision']), texto: z.string().trim().min(1).max(200) }),
    aplicar(ctx, a) {
      if (ctx.estado.diario.some((d) => normalizar(d.texto) === normalizar(a.texto))) return 'Ya estaba anotado.';
      ctx.estado.diario.push({ tipo: a.tipo, texto: a.texto });
      ctx.publicar({ tipo: 'sistema', autor: 'DM', texto: `📜 Diario (${a.tipo === 'mision' ? 'misión' : a.tipo}): ${a.texto}` });
      return 'Anotado.';
    },
  }),

  h({
    nombre: 'dar_experiencia',
    descripcion: 'Da puntos de experiencia (PX) por superar retos. Si no indicas personajes, se da a todo el grupo presente.',
    esquema: z.object({ cantidad: z.number().int().min(1).max(5000), personajes: z.array(Nombre).max(6).optional(), motivo: z.string().max(120).default('') }),
    aplicar(ctx, a) {
      const destino = a.personajes?.length ? a.personajes.map((n) => buscarPJ(ctx, n)) : ctx.personajes.filter((p) => !jugadorDe(ctx, p)?.ausente);
      const suben: string[] = [];
      for (const pj of destino) {
        const p = pj.personaje;
        p.xp += a.cantidad;
        if (p.nivel < 5 && p.xp >= XP_POR_NIVEL[p.nivel]) suben.push(p.nombre);
      }
      ctx.publicar({
        tipo: 'sistema',
        autor: 'DM',
        texto: `⭐ +${a.cantidad} PX${a.motivo ? ` (${a.motivo})` : ''} para ${destino.map((p) => p.personaje.nombre).join(', ')}.${suben.length ? ` ¡${suben.join(' y ')} puede${suben.length > 1 ? 'n' : ''} subir de nivel!` : ''}`,
      });
      return destino.map((p) => `${p.personaje.nombre}: ${p.personaje.xp} PX`).join(', ') + (suben.length ? `. Pueden subir de nivel: ${suben.join(', ')}` : '');
    },
  }),

  h({
    nombre: 'usar_recurso',
    descripcion: 'Gasta un recurso limitado de un personaje: un espacio de conjuro al lanzar un conjuro de nivel 1+ (espacio-1, espacio-2, espacio-3), furia, ki, inspiracion, tomar-aliento, accion-subita, canalizar-divinidad, forma-salvaje, imponer-manos (PG de la reserva) o puntos-hechiceria.',
    esquema: z.object({ personaje: Nombre, recurso: z.enum(Object.keys(NOMBRE_RECURSO) as [string, ...string[]]), cantidad: z.number().int().min(1).max(50).default(1) }),
    aplicar(ctx, a) {
      const pj = buscarPJ(ctx, a.personaje);
      const p = pj.personaje;
      const max = recursosMaximos(p)[a.recurso] ?? falla(`${p.nombre} no tiene ${NOMBRE_RECURSO[a.recurso]}. Tiene: ${Object.keys(recursosMaximos(p)).join(', ') || 'nada'}`);
      const usado = recursoUsado(p, a.recurso);
      if (usado + a.cantidad > max!) falla(`${p.nombre} no tiene suficiente ${NOMBRE_RECURSO[a.recurso]}: le quedan ${max! - usado} de ${max}.`);
      const e = estadoPJ(p);
      const m = a.recurso.match(/^espacio-(\d)$/);
      if (m) {
        const i = Number(m[1]) - 1;
        while (e.espaciosUsados.length <= i) e.espaciosUsados.push(0);
        e.espaciosUsados[i] += a.cantidad;
      } else e.recursos[a.recurso] = usado + a.cantidad;
      return `${p.nombre} gasta ${a.cantidad} de ${NOMBRE_RECURSO[a.recurso]}: le quedan ${max! - usado - a.cantidad}.`;
    },
  }),

  h({
    nombre: 'dar_inspiracion',
    descripcion:
      'Da ✨ inspiración a un personaje por una idea creativa, una gran interpretación o un momento divertido. El jugador la gasta cuando quiera para tirar con ventaja. Solo se tiene una a la vez. Úsala con generosidad pero sin regalarla: más o menos una por jugador por sesión.',
    esquema: z.object({ personaje: Nombre, motivo: z.string().trim().min(1).max(120) }),
    aplicar(ctx, a) {
      const pj = buscarPJ(ctx, a.personaje);
      const e = estadoPJ(pj.personaje);
      if (e.inspirado) falla(`${pj.personaje.nombre} ya tiene inspiración sin usar`);
      e.inspirado = true;
      ctx.publicar({ tipo: 'sistema', autor: 'DM', texto: `✨ ${pj.personaje.nombre} gana inspiración: ${a.motivo}. Puede gastarla para tirar con ventaja.` });
      return `${pj.personaje.nombre} tiene inspiración.`;
    },
  }),

  h({
    nombre: 'concentracion',
    descripcion:
      'Cuando un personaje lanza un conjuro de concentración, márcalo aquí (con "conjuro"). Si le hacen daño, el servidor le pide solo la salvación para no perderlo. Sin "conjuro", la concentración termina (se acabó el efecto o la soltó). Solo se mantiene uno a la vez.',
    esquema: z.object({ personaje: Nombre, conjuro: z.string().max(60).optional().describe('id del conjuro') }),
    aplicar(ctx, a) {
      const pj = buscarPJ(ctx, a.personaje);
      const p = pj.personaje;
      const e = estadoPJ(p);
      const antes = e.concentracion ? nombreConjuro(e.concentracion) : '';
      if (!a.conjuro) {
        if (!e.concentracion) falla(`${p.nombre} no se está concentrando en nada`);
        e.concentracion = undefined;
        ctx.publicar({ tipo: 'sistema', autor: 'DM', texto: `🧠 ${p.nombre} deja de concentrarse: ${antes} termina.` });
        return `${p.nombre} ya no se concentra.`;
      }
      const n = normalizar(a.conjuro);
      const id = [...p.trucos, ...p.conjuros, ...p.preparados].find((c) => c === a.conjuro || normalizar(nombreConjuro(c)) === n);
      if (!id) falla(`${p.nombre} no conoce ese conjuro. Conoce: ${[...new Set([...p.trucos, ...p.conjuros])].join(', ') || 'ninguno'}`);
      if (!conjuroPorId.get(id!)?.concentracion) falla(`${nombreConjuro(id!)} no es de concentración`);
      e.concentracion = id!;
      ctx.publicar({ tipo: 'sistema', autor: 'DM', texto: `🧠 ${p.nombre} se concentra en ${nombreConjuro(id!)}${antes && antes !== nombreConjuro(id!) ? ` (suelta ${antes})` : ''}.` });
      return `${p.nombre} se concentra en ${nombreConjuro(id!)}. Si recibe daño, el servidor le pedirá la salvación.`;
    },
  }),

  h({
    nombre: 'percepcion_pasiva',
    descripcion:
      'Revisa sin interrumpir con tiradas si alguien nota algo escondido (una trampa, una emboscada, una puerta secreta): compara la Percepción pasiva de cada personaje con la CD. Narra solo a quienes lo notaron.',
    esquema: z.object({ cd: z.number().int().min(5).max(30), que: z.string().trim().min(1).max(120).describe('Qué hay escondido (solo lo ves tú)') }),
    aplicar(ctx, a) {
      const presentes = ctx.personajes.filter((p) => !jugadorDe(ctx, p)?.ausente && (p.personaje.estado?.pv ?? 1) > 0);
      const valor = (p: FilaPersonaje) => calcular(p.personaje).percepcionPasiva;
      const notan = presentes.filter((p) => valor(p) >= a.cd);
      const no = presentes.filter((p) => valor(p) < a.cd);
      ctx.publicar({
        tipo: 'sistema',
        autor: 'DM',
        texto: notan.length ? `👁️ ${notan.map((p) => p.personaje.nombre).join(', ')} ${notan.length > 1 ? 'notan' : 'nota'} algo…` : '👁️ Nadie nota nada raro… por ahora.',
      });
      const lista = (xs: FilaPersonaje[]) => xs.map((p) => `${p.personaje.nombre} (${valor(p)})`).join(', ') || 'nadie';
      return `Percepción pasiva contra CD ${a.cd} (${a.que}). Lo notan: ${lista(notan)}. No lo notan: ${lista(no)}.`;
    },
  }),

  h({
    nombre: 'dejar_botin',
    descripcion:
      'Deja objetos encontrados en un botín común: cada jugador toma lo que quiera con un toque (o lo votan). Úsalo para tesoros de un cofre o de enemigos derrotados. Para el oro usa dar_oro sin personaje (se reparte solo).',
    esquema: z.object({
      objetos: z
        .array(z.object({ nombre: z.string().trim().min(1).max(60), cantidad: z.number().int().min(1).max(100).default(1), descripcion: z.string().max(300).optional() }))
        .min(1)
        .max(10),
    }),
    aplicar(ctx, a) {
      const b = ctx.estado.botin;
      for (const o of a.objetos) {
        const ya = b.find((x) => normalizar(x.nombre) === normalizar(o.nombre));
        if (ya) ya.cantidad = Math.min(100, ya.cantidad + o.cantidad);
        else if (b.length < 20) b.push({ nombre: o.nombre, cantidad: o.cantidad, ...(o.descripcion ? { descripcion: o.descripcion } : {}) });
      }
      const texto = a.objetos.map((o) => `${o.cantidad > 1 ? `${o.cantidad} × ` : ''}${o.nombre}`).join(', ');
      ctx.publicar({ tipo: 'sistema', autor: 'DM', texto: `💰 Botín para repartir: ${texto}. Tomen lo que quieran desde «Botín».` });
      return `Botín listo para repartir: ${texto}.`;
    },
  }),

  h({
    nombre: 'recordar',
    descripcion:
      'Guarda lo que decidiste para ser consistente después. tipo "regla": cómo resolviste algo («trepar el molino: Atletismo CD 12»). tipo "pnj": cómo trató el grupo a un PNJ y qué piensa de ellos (con "nombre"; se actualiza).',
    esquema: z.object({ tipo: z.enum(['regla', 'pnj']), nombre: z.string().trim().max(60).optional(), texto: z.string().trim().min(1).max(200) }),
    aplicar(ctx, a) {
      const m = ctx.estado.memoria;
      if (a.tipo === 'pnj') {
        if (!a.nombre) falla('Para un PNJ indica su nombre');
        const ya = m.find((x) => x.tipo === 'pnj' && normalizar(x.nombre ?? '') === normalizar(a.nombre!));
        if (ya) ya.texto = a.texto;
        else m.push({ tipo: 'pnj', nombre: a.nombre, texto: a.texto });
      } else {
        if (m.some((x) => x.tipo === 'regla' && normalizar(x.texto) === normalizar(a.texto))) return 'Ya estaba anotada.';
        m.push({ tipo: 'regla', texto: a.texto });
        ctx.publicar({ tipo: 'sistema', autor: 'DM', texto: `📏 Regla de la mesa: ${a.texto}` });
      }
      // Lo más viejo se olvida primero.
      if (m.length > 40) m.splice(0, m.length - 40);
      return 'Recordado.';
    },
  }),

  h({
    nombre: 'reloj',
    descripcion:
      'Reloj de amenaza que todos ven («⏳ El molino despierta»): da ritmo sin presionar. crear (con total de segmentos, 4–8 es lo normal; "solo": true si avanza un paso por cada turno tuyo fuera de combate), avanzar o retroceder (pasos), quitar. Cuando se llena, haz que pase. Máximo 3.',
    esquema: z.object({
      accion: z.enum(['crear', 'avanzar', 'retroceder', 'quitar']),
      nombre: z.string().trim().min(1).max(60),
      total: z.number().int().min(2).max(12).default(6),
      pasos: z.number().int().min(1).max(12).default(1),
      solo: z.boolean().default(false),
    }),
    aplicar(ctx, a) {
      const rs = ctx.estado.relojes;
      const r = rs.find((x) => normalizar(x.nombre) === normalizar(a.nombre));
      if (a.accion === 'crear') {
        if (r) falla(`Ya existe el reloj «${r.nombre}»`);
        if (rs.length >= 3) falla(`Ya hay 3 relojes: quita uno. Relojes: ${rs.map((x) => x.nombre).join(', ')}`);
        rs.push({ nombre: a.nombre, actual: 0, total: a.total, solo: a.solo });
        ctx.publicar({ tipo: 'sistema', autor: 'DM', texto: `⏳ Nuevo reloj: ${a.nombre} (0/${a.total}).` });
        return `Reloj «${a.nombre}» creado (0/${a.total}).`;
      }
      if (!r) falla(`No hay un reloj «${a.nombre}». Relojes: ${rs.map((x) => x.nombre).join(', ') || 'ninguno'}`);
      if (a.accion === 'quitar') {
        ctx.estado.relojes = rs.filter((x) => x !== r);
        return `Reloj «${r!.nombre}» quitado.`;
      }
      return moverReloj(ctx, r!, a.accion === 'avanzar' ? a.pasos : -a.pasos);
    },
  }),

  h({
    nombre: 'descansar',
    descripcion: 'El grupo descansa. Corto (1 hora): cada herido gasta un Dado de Golpe y recupera algunos recursos. Largo (8 horas): recupera toda la vida, los espacios de conjuro y los recursos.',
    esquema: z.object({ tipo: z.enum(['corto', 'largo']) }),
    aplicar(ctx, a) {
      if (ctx.estado.combate) falla('No se puede descansar en pleno combate');
      const lineas: string[] = [];
      for (const pj of ctx.personajes) {
        const p = pj.personaje;
        const e = estadoPJ(p);
        const hoja = calcular(p);
        if (e.condiciones.includes('muerto')) continue; // Descansar no revive a nadie.
        if (a.tipo === 'largo') {
          e.pv = hoja.pvMax;
          e.pvTemp = 0;
          e.espaciosUsados = [];
          e.recursos = {};
          e.dadosGolpeUsados = Math.max(0, e.dadosGolpeUsados - Math.max(1, Math.floor(p.nivel / 2)));
          e.condiciones = e.condiciones.filter((c) => c !== 'inconsciente' && c !== 'estable');
          e.salvacionesMuerte = { exitos: 0, fallos: 0 };
          e.concentracion = undefined;
          lineas.push(`${p.nombre}: PV ${e.pv}/${hoja.pvMax}`);
        } else {
          for (const r of RECURSOS_DESCANSO_CORTO) delete e.recursos[r];
          e.concentracion = undefined; // una hora de descanso: casi ningún conjuro dura tanto
          if (p.clase === 'brujo') e.espaciosUsados = [];
          if (p.clase === 'bardo' && p.nivel >= 5) delete e.recursos.inspiracion;
          if (e.pv < hoja.pvMax && e.dadosGolpeUsados < p.nivel) {
            const cura = Math.max(1, ctx.azar(hoja.dadoGolpe) + hoja.mods.con);
            e.dadosGolpeUsados++;
            lineas.push(`${p.nombre} gasta un Dado de Golpe: ${curarPJ(pj, cura)}`);
          } else lineas.push(`${p.nombre}: PV ${e.pv}/${hoja.pvMax}`);
        }
      }
      const texto = `${a.tipo === 'largo' ? '🌙 Descanso largo' : '☕ Descanso corto'}. ${lineas.join(' · ')}`;
      ctx.publicar({ tipo: 'sistema', autor: 'DM', texto });
      // Un descanso dura al menos una hora: se pasan las condiciones de rondas y las que duraban hasta este descanso.
      vencerDuraciones(ctx, (d) => !!d.rondas || d.hasta === 'descanso_corto' || d.hasta === 'fin_combate' || (a.tipo === 'largo' && d.hasta === 'descanso_largo'));
      return texto;
    },
  }),
];

export const herramientaPorNombre = new Map(HERRAMIENTAS.map((x) => [x.nombre, x]));

/** Definiciones en formato OpenAI (JSON Schema generado desde Zod). */
export const DEFINICIONES: DefinicionHerramienta[] = HERRAMIENTAS.map((x) => {
  const { $schema: _s, ...parametros } = z.toJSONSchema(x.esquema, { io: 'input' }) as Record<string, unknown>;
  return { type: 'function', function: { name: x.nombre, description: x.descripcion, parameters: parametros } };
});

/** Valida y aplica una llamada de la IA. Lanza ErrorHerramienta si algo no cuadra. */
export function ejecutar(ctx: Contexto, nombre: string, argumentos: string): string {
  const herr = herramientaPorNombre.get(nombre) ?? falla(`No existe la herramienta «${nombre}»`);
  let datos: unknown;
  try {
    datos = argumentos.trim() ? JSON.parse(argumentos) : {};
  } catch {
    falla('Los argumentos no son JSON válido');
  }
  const r = herr!.esquema.safeParse(datos);
  if (!r.success) falla(`Argumentos inválidos: ${r.error.issues.map((i) => `${i.path.join('.') || '(raíz)'}: ${i.message}`).join('; ')}`);
  return herr!.aplicar(ctx, r.data);
}
