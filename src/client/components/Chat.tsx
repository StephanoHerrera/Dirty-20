import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { ArrowDown, Check, Feather, HeartCrack, Info, MessagesSquare, Quote, Share2, ShieldCheck, Star, Swords, TriangleAlert, Volume2, X, Zap } from 'lucide-react';
import type { JugadorPublico, Mensaje, PersonajeEnMesa } from '../../shared/types';
import { COLOR_ENEMIGO, nombreCorto } from '../actores';
import { leerAviso } from '../iconos';
import { Boton } from '../ui';
import { DadoPlano } from './Dados';
import { Retrato } from './Medalla';

/** Quita el bloque de sugerencias del texto que llega en streaming. */
const sinSugerencias = (t: string) => t.split(/\n?\s*\**SUGERENCIAS/i)[0];

/* ---------- Agrupar: lo parecido y seguido va junto ---------- */

type Bloque =
  | { tipo: 'mensaje'; clave: number; m: Mensaje }
  /** Avisos del juego seguidos: una sola tarjeta con varias líneas. */
  | { tipo: 'avisos'; clave: number; ms: Mensaje[] }
  /** Tiros libres seguidos de la misma persona: una fila de dados. */
  | { tipo: 'libres'; clave: number; ms: Mensaje[] };

const esLibre = (m: Mensaje) => m.tipo === 'tirada' && !!m.tirada && !m.tirada.pedidaPorDm;
const esAnuncio = (m: Mensaje) => !!m.resumenSesion || m.texto.startsWith('⚔️') || m.texto.startsWith('🏳️');

export function agrupar(mensajes: Mensaje[]): Bloque[] {
  const xs: Bloque[] = [];
  for (const m of mensajes) {
    const u = xs.at(-1);
    if (m.tipo === 'sistema' && !esAnuncio(m)) {
      if (u?.tipo === 'avisos') u.ms.push(m);
      else xs.push({ tipo: 'avisos', clave: m.id, ms: [m] });
    } else if (esLibre(m)) {
      if (u?.tipo === 'libres' && u.ms[0].autorId === m.autorId) u.ms.push(m);
      else xs.push({ tipo: 'libres', clave: m.id, ms: [m] });
    } else xs.push({ tipo: 'mensaje', clave: m.id, m });
  }
  return xs;
}

/* ---------- La historia ---------- */

interface Quien {
  color: string;
  clase?: string;
  imagen?: string;
}

export function Chat({
  mensajes,
  jugadores,
  personajes = [],
  yo,
  nuevosDesde,
  parcial,
  pensando = false,
  leer,
  antes,
}: {
  mensajes: Mensaje[];
  jugadores: JugadorPublico[];
  personajes?: PersonajeEnMesa[];
  yo?: string;
  nuevosDesde: number;
  parcial: string | null;
  /** El DM está preparando su respuesta (aún no hay texto). */
  pensando?: boolean;
  /** Lee una narración en voz alta (si el navegador puede). */
  leer?: (texto: string) => void;
  /** Va arriba de los mensajes (la sala de espera). */
  antes?: ReactNode;
}) {
  const caja = useRef<HTMLDivElement>(null);
  // Si estás leyendo lo de arriba, no te mueve: solo baja solo cuando ya estabas al final.
  const alFinal = useRef(!antes);
  const puesto = useRef(-1);
  const [lejos, setLejos] = useState(false);
  const [sinVer, setSinVer] = useState(0);

  const quienes = useMemo(() => {
    const r = new Map<string, Quien>();
    for (const j of jugadores) {
      const p = personajes.find((x) => x.jugadorId === j.id)?.personaje;
      r.set(j.id, { color: j.color, clase: p?.clase, imagen: p?.identidad.imagen });
    }
    return r;
  }, [jugadores, personajes]);

  // Los nombres del grupo se pintan de su color dentro de la narración.
  const nombres = useMemo(
    () => personajes.map((p) => ({ nombre: nombreCorto(p.personaje.nombre), color: jugadores.find((j) => j.id === p.jugadorId)?.color ?? '#f59e0b', mio: p.jugadorId === yo })).filter((x) => x.nombre.length > 2),
    [personajes, jugadores, yo],
  );
  const bloques = useMemo(() => agrupar(mensajes), [mensajes]);

  // Al terminar de escribirse, la narración se queda en pantalla hasta que llega el mensaje definitivo:
  // así no parpadea ni se vuelve a animar algo que ya se leyó.
  const enVivo = parcial !== null ? sinSugerencias(parcial) : '';
  const ultimaNarracion = useMemo(() => mensajes.findLast((m) => m.tipo === 'narracion')?.id ?? 0, [mensajes]);
  const escrita = useRef<{ texto: string; desde: number } | null>(null);
  const [, repintar] = useState(0);
  if (enVivo.trim()) escrita.current = { texto: enVivo, desde: escrita.current?.desde ?? ultimaNarracion };
  const yaLeida = escrita.current && ultimaNarracion > escrita.current.desde ? ultimaNarracion : 0;
  const texto = enVivo.trim() ? enVivo : escrita.current && !yaLeida ? escrita.current.texto : '';
  const leidas = useRef(new Set<number>());
  if (yaLeida) leidas.current.add(yaLeida);
  useEffect(() => {
    if (parcial !== null || !escrita.current) return;
    const t = setTimeout(
      () => {
        escrita.current = null;
        repintar((n) => n + 1);
      },
      yaLeida ? 0 : 900,
    );
    return () => clearTimeout(t);
  }, [parcial, yaLeida]);

  /**
   * Baja a lo último. Si lo último es una narración larga, se acomoda en su primer renglón: se empieza
   * a leer por el principio, no por el final.
   */
  const bajar = useCallback((hastaElFondo = false) => {
    const c = caja.current;
    if (!c) return;
    const fondo = c.scrollHeight - c.clientHeight;
    const ultima = c.querySelector<HTMLElement>('[data-ultima]');
    const top = hastaElFondo || !ultima ? fondo : Math.max(0, Math.min(fondo, ultima.offsetTop - 12));
    puesto.current = top;
    c.scrollTo({ top, behavior: hastaElFondo ? 'smooth' : 'instant' });
  }, []);

  useLayoutEffectSeguro(() => {
    if (alFinal.current) bajar();
  }, [texto, pensando]);
  // Al empezar la aventura, la sala de espera desaparece y se pasa a la historia.
  const enEspera = !!antes;
  useLayoutEffectSeguro(() => {
    if (enEspera) return;
    alFinal.current = true;
    bajar();
  }, [enEspera]);
  const cuantos = useRef(mensajes.length);
  useLayoutEffectSeguro(() => {
    const nuevos = mensajes.length - cuantos.current;
    cuantos.current = mensajes.length;
    const mio = mensajes.at(-1)?.autorId === yo;
    if (alFinal.current || (nuevos > 0 && mio)) bajar();
    else if (nuevos > 0) setSinVer((n) => n + nuevos);
  }, [mensajes]);
  // Si cambia el tamaño (teclado, panel de abajo), se queda pegado al final.
  useEffect(() => {
    if (!caja.current) return;
    const o = new ResizeObserver(() => alFinal.current && bajar());
    o.observe(caja.current);
    return () => o.disconnect();
  }, [bajar]);

  function alDesplazar() {
    const c = caja.current!;
    const falta = c.scrollHeight - c.scrollTop - c.clientHeight;
    // Donde lo dejó la mesa cuenta como «al día»; si la persona se movió, se le respeta.
    alFinal.current = falta < 60 || Math.abs(c.scrollTop - puesto.current) < 3;
    setLejos(falta > 320);
    if (alFinal.current) setSinVer(0);
  }

  return (
    <div className="relative min-h-0 flex-1">
      <div ref={caja} onScroll={alDesplazar} className="absolute inset-0 overflow-x-hidden overflow-y-auto overscroll-contain" role="log" aria-live="polite" aria-label="Narración y chat">
        <div className="mx-auto flex min-h-full max-w-[46rem] flex-col gap-3 px-3 py-4 break-words sm:px-5">
          {antes}
          {mensajes.length === 0 && !antes && (
            <div className="m-auto py-10 text-center text-tinta-2">
              <Feather className="anim-flotar mx-auto mb-2 size-10! text-amb-2" />
              <p className="titulo text-2xl">La aventura está por empezar…</p>
            </div>
          )}
          {bloques.map((b, i) => {
            const id = b.tipo === 'mensaje' ? b.m.autorId : b.ms[0].autorId;
            const ultimo = b.tipo === 'mensaje' ? b.m.id : b.ms.at(-1)!.id;
            const narracion = i === bloques.length - 1 && !texto && !pensando && b.tipo === 'mensaje' && b.m.tipo === 'narracion';
            return <Pieza key={b.clave} ultima={narracion} b={b} hasta={ultimo} quien={id ? quienes.get(id) : undefined} mio={!!id && id === yo} nuevosDesde={leidas.current.has(ultimo) ? ultimo : nuevosDesde} leer={leer} nombres={nombres} />;
          })}
          {texto ? (
            <div data-ultima className="pergamino px-4 pt-3 pb-4 sm:px-5" aria-busy="true">
              <EtiquetaDM escribe={parcial !== null} />
              <Narracion texto={texto} nombres={nombres} cursor={parcial !== null} capitular={conCapital(texto, true)} />
            </div>
          ) : (
            (pensando || parcial !== null) && <DMEscribe />
          )}
        </div>
      </div>
      {(lejos || sinVer > 0) && (
        <button type="button" onClick={() => bajar(true)} className="anim-brotar boton boton-ambiente boton-chico absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full">
          <ArrowDown /> {sinVer > 0 ? `${sinVer} ${sinVer === 1 ? 'mensaje nuevo' : 'mensajes nuevos'}` : 'Ir al final'}
        </button>
      )}
    </div>
  );
}

const useLayoutEffectSeguro = typeof window === 'undefined' ? useEffect : useLayoutEffect;

type Nombre = { nombre: string; color: string; mio: boolean };

/** Solo se redibuja si cambió algo suyo: con 300 mensajes, el celular lo agradece. */
const Pieza = memo(
  function Pieza({ b, ultima, quien, mio, nuevosDesde, leer, nombres }: { b: Bloque; ultima: boolean; hasta: number; quien?: Quien; mio: boolean; nuevosDesde: number; leer?: (texto: string) => void; nombres: Nombre[] }) {
    if (b.tipo === 'avisos') return <Avisos ms={b.ms} nuevosDesde={nuevosDesde} />;
    if (b.tipo === 'libres') return <TirosLibres ms={b.ms} quien={quien} nuevosDesde={nuevosDesde} />;
    const { m } = b;
    const nuevo = m.id > nuevosDesde;
    if (m.resumenSesion) return <TarjetaSesion m={m} />;
    if (m.tipo === 'narracion')
      return (
        <article data-ultima={ultima || undefined} className={`pergamino px-4 pt-3 pb-4 sm:px-5 ${nuevo ? 'anim-desplegar' : ''}`}>
          <div className="flex items-center justify-between gap-2">
            <EtiquetaDM />
            {leer && (
              <button type="button" onClick={() => leer(m.texto)} className="redondo -my-1 -mr-1.5 size-9 text-[#9a7331] hover:bg-pergamino-2" aria-label="Leer en voz alta" title="Leer en voz alta">
                <Volume2 />
              </button>
            )}
          </div>
          <Narracion texto={m.texto} nombres={nombres} capitular={conCapital(m.texto)} />
        </article>
      );
    if (m.tipo === 'tirada' && m.tirada) return <TarjetaTirada m={m} color={quien?.color} nuevo={nuevo} />;
    if (m.tipo === 'sistema') return <Anuncio texto={m.texto} nuevo={nuevo} />;
    return <Globo m={m} quien={quien} mio={mio} nuevo={nuevo} />;
  },
  (a, b) => a.b.clave === b.b.clave && a.hasta === b.hasta && a.ultima === b.ultima && a.mio === b.mio && a.quien?.color === b.quien?.color && a.quien?.imagen === b.quien?.imagen && a.quien?.clase === b.quien?.clase && a.nombres === b.nombres && !!a.leer === !!b.leer,
);

/* ---------- Narración del DM ---------- */

/** Letra capital en las narraciones largas que empiezan con una letra (no con «, — ni ¡). En vivo se pone desde el principio. */
const conCapital = (texto: string, enVivo = false) => (enVivo || texto.length > 140) && /^\p{L}/u.test(texto.trimStart());

function EtiquetaDM({ escribe }: { escribe?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-sm font-extrabold text-[#8a6120]">
      <Feather className={`size-4.5! ${escribe ? 'anim-pluma' : ''}`} /> {escribe ? 'El DM narra…' : 'El DM narra'}
    </span>
  );
}

/** El DM prepara su respuesta: una pluma que escribe. */
function DMEscribe() {
  return (
    <div className="pergamino anim-subir flex items-center gap-3 self-start py-3 pr-6 pl-4" role="status">
      <Feather className="anim-pluma size-7! text-rubi" />
      <span className="font-libro text-lg font-semibold text-pergamino-tinta italic">
        El DM está pensando
        {[0, 1, 2].map((i) => (
          <span key={i} className="anim-punto ml-0.5 inline-block" style={{ animationDelay: `${i * 0.16}s` }}>
            .
          </span>
        ))}
      </span>
    </div>
  );
}

const escaparRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Los nombres del grupo, de su color. */
function pintarNombres(texto: string, nombres: Nombre[]): ReactNode {
  if (!nombres.length) return texto;
  const r = new RegExp(`(?<!\\p{L})(${nombres.map((n) => escaparRegex(n.nombre)).join('|')})(?!\\p{L})`, 'gu');
  return texto.split(r).map((x, i) => {
    const n = i % 2 ? nombres.find((y) => y.nombre === x) : undefined;
    return n ? (
      <strong key={i} className={`tinta-jugador font-bold ${n.mio ? 'underline decoration-2 underline-offset-2' : ''}`} style={{ ['--jugador' as string]: n.color } as CSSProperties}>
        {x}
      </strong>
    ) : (
      x
    );
  });
}

/** Separa lo que dicen los personajes (entre comillas o con guion largo) de lo que se describe. */
function Narracion({ texto, nombres, capitular, cursor }: { texto: string; nombres: Nombre[]; capitular?: boolean; cursor?: boolean }) {
  const parrafos = texto.split(/\n+/).filter((x) => x.trim());
  return (
    <div className="narracion mt-1">
      {parrafos.map((p, i) => (
        <p key={i} className={capitular && i === 0 ? 'capitular' : undefined}>
          {/^\s*[—–]/.test(p) ? (
            <span className="dialogo">{pintarNombres(p, nombres)}</span>
          ) : (
            p.split(/(«[^»]*»|“[^”]*”|"[^"]*")/).map((x, k) =>
              k % 2 ? (
                <span key={k} className="dialogo">
                  {pintarNombres(x, nombres)}
                </span>
              ) : (
                <span key={k}>{pintarNombres(x, nombres)}</span>
              ),
            )
          )}
          {cursor && i === parrafos.length - 1 && <span className="ml-0.5 inline-block h-[1em] w-[3px] translate-y-[0.15em] animate-pulse rounded bg-rubi motion-reduce:animate-none" aria-hidden />}
        </p>
      ))}
    </div>
  );
}

/* ---------- Lo que hacen los jugadores ---------- */

function Globo({ m, quien, mio, nuevo }: { m: Mensaje; quien?: Quien; mio: boolean; nuevo: boolean }) {
  const color = quien?.color ?? '#8a7fa0';
  const autor = m.accion && m.personaje ? m.personaje : m.autor;
  const habla = /^(digo|le digo)\b.*«/i.test(m.texto);
  return (
    <div className={`flex max-w-[92%] items-end gap-2 ${mio ? 'flex-row-reverse self-end' : 'self-start'} ${nuevo ? (mio ? 'anim-derecha' : 'anim-izquierda') : ''}`} style={{ ['--jugador' as string]: color } as CSSProperties}>
      <Retrato nombre={autor} color={color} clase={m.ooc ? undefined : quien?.clase} imagen={m.ooc ? undefined : quien?.imagen} tam="sm" />
      <div className={`min-w-0 px-3.5 py-2 ${m.ooc ? 'rounded-[1.2rem] border-2 border-dashed border-linea-2 bg-white/70' : 'globo'} ${mio ? 'rounded-br-md' : 'rounded-bl-md'}`}>
        <p className="flex flex-wrap items-baseline gap-x-1.5 text-sm leading-tight">
          <strong className="tinta-jugador font-extrabold">{mio ? `${autor} (tú)` : autor}</strong>
          {m.ooc ? (
            <span className="inline-flex items-center gap-1 text-xs font-bold text-tinta-3">
              <MessagesSquare className="size-3.5!" /> fuera del juego
            </span>
          ) : (
            m.accion && m.personaje && m.personaje !== m.autor && !mio && <span className="text-xs font-bold text-tinta-3">{m.autor}</span>
          )}
        </p>
        <p className={`mt-0.5 whitespace-pre-wrap ${m.ooc ? 'text-[0.95rem] text-tinta-2' : ''} ${habla ? 'italic' : ''}`}>
          {habla && <Quote className="mr-1 inline size-3.5! -translate-y-0.5 opacity-50" aria-hidden />}
          {m.texto}
        </p>
      </div>
    </div>
  );
}

/* ---------- Avisos del juego ---------- */

function Avisos({ ms, nuevosDesde }: { ms: Mensaje[]; nuevosDesde: number }) {
  return (
    <ul className="space-y-1 px-1 sm:px-6">
      {ms.map((m) => {
        const { Icono, familia, texto } = leerAviso(m.texto);
        return (
          <li key={m.id} className={`fam-${familia} flex items-start gap-2 text-[0.92rem] leading-snug ${m.id > nuevosDesde ? 'anim-subir' : ''}`}>
            <span className="insignia mt-px size-6.5 rounded-[0.6rem] text-[0.8rem]" aria-hidden>
              <Icono />
            </span>
            <span className="min-w-0 flex-1 pt-0.5 font-semibold" style={{ color: 'var(--f-tinta)' }}>
              {/* «… CD 12. ⚠️ Si falla: cae al río.» → el riesgo, en su propio renglón y color. */}
              {texto.split(/\s*⚠️\s*/).map((t, i) =>
                i ? (
                  <span key={i} className="mt-0.5 flex items-start gap-1.5 text-brasa-tinta">
                    <TriangleAlert className="mt-[0.15em] text-brasa" aria-hidden /> {t}
                  </span>
                ) : (
                  t
                ),
              )}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** Empieza o termina un combate: un listón que parte la historia en dos. */
function Anuncio({ texto, nuevo }: { texto: string; nuevo: boolean }) {
  const { Icono, texto: t } = leerAviso(texto);
  const combate = texto.startsWith('⚔️');
  const [titulo, ...resto] = t.split(/(?<=[!.])\s+/);
  return (
    <div className={`my-1 flex flex-col items-center gap-1.5 text-center ${nuevo ? 'anim-caer' : ''}`}>
      <p className={`liston titulo flex items-center gap-2 py-2 text-2xl font-bold text-white ${combate ? 'bg-rubi' : 'bg-bosque'}`}>
        <Icono /> {titulo.replace(/\.$/, '')}
      </p>
      {resto.length > 0 && <p className="max-w-prose text-sm font-bold text-tinta-2">{resto.join(' ')}</p>}
    </div>
  );
}

/* ---------- Dados ---------- */

/** La cuenta sin el «= total» final (el total ya va en grande). Vacía si no aporta nada: un solo dado sin bono. */
function desglose(t: NonNullable<Mensaje['tirada']>) {
  if (t.dados.length <= 1 && !t.modificador && !t.descartados.length) return '';
  return t.texto.replace(/\s*=\s*-?\d+\s*$/, '').replace(/^\((.*)\)$/, '$1');
}

function TirosLibres({ ms, quien, nuevosDesde }: { ms: Mensaje[]; quien?: Quien; nuevosDesde: number }) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 px-2" style={{ ['--jugador' as string]: quien?.color ?? '#8a7fa0' } as CSSProperties}>
      <span className="text-sm font-bold text-tinta-3">
        <span className="tinta-jugador">{ms[0].autor}</span> tiró{' '}
        <span className="pastilla fam-piedra" title="Tiros por su cuenta: no resuelven nada en la historia">
          libre
        </span>
      </span>
      {ms.map((m) => {
        const t = m.tirada!;
        const cuenta = desglose(t);
        return (
          <span key={m.id} className={`inline-flex items-center gap-1 ${m.id > nuevosDesde ? 'anim-caer' : ''}`} title={`${t.etiqueta ? `${t.etiqueta}: ` : ''}${t.formula} → ${t.texto}`}>
            <DadoPlano caras={t.caras} valor={t.total} tam={40} color={t.natural20 ? '#e09a12' : t.natural1 ? '#b4233a' : undefined} />
            {(t.etiqueta || cuenta) && (
              <span className="text-xs leading-tight font-bold text-tinta-3">
                {t.etiqueta && <span className="block text-tinta-2">{t.etiqueta}</span>}
                {cuenta}
              </span>
            )}
          </span>
        );
      })}
    </div>
  );
}

/** Lo que hizo el golpe: cuánto daño, a quién y cómo quedó. */
function leerGolpe(texto: string) {
  const m = texto.match(/([^.→]+?) recibe (\d+) de daño.*?: PV (\d+)\/(\d+)/);
  return m ? { quien: nombreCorto(m[1].trim()), dano: Number(m[2]), pv: Number(m[3]), max: Number(m[4]) } : null;
}

/**
 * Cada dato una sola vez: el dado con el total, quién y qué tiró, la cuenta si tiene algo que sumar,
 * contra qué (CD o CA) y cómo salió.
 */
function TarjetaTirada({ m, color, nuevo }: { m: Mensaje; color?: string; nuevo: boolean }) {
  const t = m.tirada!;
  const especial = t.natural20 ? 'veinte' : t.natural1 ? 'uno' : null;
  const ca = m.texto.match(/vs CA (\d+)/)?.[1];
  const esAtaque = !!ca;
  const enemigo = !m.autorId;
  const golpe = esAtaque && t.exito ? leerGolpe(m.texto) : null;
  const cuenta = desglose(t);
  // Verde es bueno para el grupo y rojo es malo: si acierta un enemigo, es rojo.
  const familia = t.exito === undefined ? 'violeta' : t.exito === enemigo ? 'rubi' : t.natural20 && t.exito ? 'oro' : 'bosque';
  const aviso = especial === 'veinte' ? (enemigo ? 'border-rubi! bg-rubi-claro!' : 'destello border-oro! bg-oro-claro!') : especial === 'uno' && !enemigo ? 'border-rubi! bg-rubi-claro!' : enemigo ? 'border-[#f0c3cb]! bg-[#fff6f7]!' : '';
  const veredicto =
    t.exito === undefined
      ? null
      : esAtaque
        ? t.natural20 && t.exito
          ? '¡Crítico!'
          : t.exito
            ? 'Impacta'
            : 'Falla'
        : t.exito
          ? 'Éxito'
          : 'Fallo';
  const IconoV = esAtaque ? (t.exito ? Swords : ShieldCheck) : t.exito ? Check : X;
  return (
    <div
      className={`carta relative mx-auto w-full max-w-md overflow-hidden p-3 ${aviso} ${nuevo ? 'anim-caer' : ''}`}
      style={{ ['--jugador' as string]: color ?? COLOR_ENEMIGO } as CSSProperties}
    >
      <div className="flex items-center gap-3">
        <span className="flex flex-none items-center">
          <DadoPlano caras={t.caras} valor={t.total} tam={62} color={especial === 'veinte' ? '#e09a12' : especial === 'uno' ? '#b4233a' : enemigo ? '#a13a4c' : undefined} />
          {t.descartados.length > 0 && <DadoPlano caras={t.caras} valor={t.descartados[0]} tam={30} apagado className="-ml-2 self-end" />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="leading-tight">
            <strong className="tinta-jugador font-extrabold">{nombreCorto(m.autor)}</strong> <span className="text-[0.95rem] text-tinta-2">· {t.etiqueta || t.formula}</span>
          </p>
          <p className="mt-0.5 text-sm font-semibold text-tinta-3 tabular-nums">
            {cuenta && <span>{cuenta}</span>}
            {cuenta && (ca || t.cd !== undefined) && ' · '}
            {ca ? `contra CA ${ca}` : t.cd !== undefined ? `CD ${t.cd}` : ''}
          </p>
          {t.razon && (
            <p className="mt-0.5 flex items-start gap-1 text-[0.8rem] leading-snug font-semibold text-cielo-tinta">
              <Info className="mt-0.5 size-3.5!" /> {t.razon}
            </p>
          )}
        </div>
        {veredicto && (
          <span className={`fam-${familia} pastilla self-start px-2.5 py-1 text-sm font-extrabold`}>
            <IconoV className="size-4! stroke-[3]" /> {veredicto}
          </span>
        )}
      </div>
      {golpe && (
        <p className="fam-rubi mt-2 flex items-center gap-2 border-t border-linea pt-2 text-[0.95rem] font-bold text-rubi-tinta">
          <span className="insignia size-7 text-sm" aria-hidden>
            <Zap />
          </span>
          <span className="titulo text-2xl text-rubi">−{golpe.dano}</span>
          <span className="min-w-0 flex-1 truncate">{golpe.quien}</span>
          <span className="flex-none text-sm font-extrabold tabular-nums">{golpe.pv > 0 ? `${golpe.pv}/${golpe.max} PG` : '¡Fuera de combate!'}</span>
        </p>
      )}
      {especial === 'veinte' && !(esAtaque && t.exito) && (
        <p className="titulo mt-1.5 flex items-center justify-center gap-1.5 text-xl font-bold text-oro-tinta">
          <Star className="fill-oro" /> ¡20 natural!
        </p>
      )}
      {especial === 'uno' && (
        <p className="titulo mt-1.5 flex items-center justify-center gap-1.5 text-xl font-bold text-rubi-tinta">
          <HeartCrack /> 1 natural… {enemigo ? 'le sale muy mal' : 'algo sale muy mal'}
        </p>
      )}
    </div>
  );
}

/* ---------- Fin de sesión ---------- */

/** Tarjeta de fin de sesión: qué pasó, la experiencia y los momentos destacados, lista para compartir. */
function TarjetaSesion({ m }: { m: Mensaje }) {
  const r = m.resumenSesion!;
  const [copiado, setCopiado] = useState(false);
  async function compartir() {
    try {
      if (navigator.share) await navigator.share({ text: m.texto });
      else {
        await navigator.clipboard.writeText(m.texto);
        setCopiado(true);
      }
    } catch {
      // Cancelado o sin permiso: no pasa nada.
    }
  }
  return (
    <article className="carta mx-auto w-full max-w-lg overflow-hidden border-oro!" aria-label="Resumen de la sesión">
      <header className="barra-mesa px-5 py-4 text-center">
        <p className="font-bold opacity-90">Fin de la sesión {r.numero}</p>
        <h3 className="titulo text-3xl font-bold">{r.campana}</h3>
      </header>
      <div className="space-y-3.5 p-5">
        <p className="font-libro text-[1.12rem] leading-relaxed">{r.historia}</p>
        {r.xp.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {r.xp.map((x) => (
              <span key={x.nombre} className="pastilla fam-oro py-1">
                <Star className="size-4!" /> {x.nombre} +{x.xp} PX
              </span>
            ))}
          </div>
        )}
        {r.destacados.length > 0 && (
          <ul className="space-y-1 font-semibold">
            {r.destacados.map((d) => (
              <li key={d}>{d}</li>
            ))}
          </ul>
        )}
        {r.frase && (
          <blockquote className="aviso fam-violeta flex items-start gap-2 px-3 py-2 font-libro text-lg italic">
            <Quote className="mt-1" /> {r.frase}
          </blockquote>
        )}
        <Boton variante="familia" className="fam-bosque w-full" onClick={() => void compartir()}>
          {copiado ? <Check /> : <Share2 />}
          {copiado ? 'Copiado: pégalo en WhatsApp' : 'Compartir en el grupo'}
        </Boton>
      </div>
    </article>
  );
}
