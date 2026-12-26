import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import {
  Backpack,
  ChevronDown,
  ChevronUp,
  CircleCheck,
  Coins,
  Dices,
  Ellipsis,
  Feather,
  FastForward,
  HeartPulse,
  Hourglass,
  Lightbulb,
  MessageCircle,
  MessagesSquare,
  Orbit,
  PackageCheck,
  Pause,
  Play,
  RefreshCw,
  Search,
  SendHorizontal,
  ShieldAlert,
  Skull,
  Swords,
  Tent,
  TriangleAlert,
  Vote,
  WandSparkles,
  X,
  Zap,
} from 'lucide-react';
import type { EstadoSala } from '../../shared/types';
import type { PeticionTirada } from '../../shared/schemas';
import type { Personaje } from '../../shared/personaje';
import { actoresDe, hojaDe } from '../actores';
import type { Familia, Icono } from '../iconos';
import { Aviso, Boton } from '../ui';
import type { Respuesta } from '../useSala';
import { BandejaDados } from './Dados';
import {
  Panel,
  PanelAtacar,
  PanelBuscar,
  PanelDescansar,
  PanelFrase,
  PanelHablar,
  PanelMagia,
  PanelMas,
  PanelObjeto,
  PanelPreparado,
  conjurosListos,
  fraseAtaque,
  talentosDe,
  type Extra,
  type Tono,
} from './acciones/PanelesAccion';
import { TiradaAjena, TiradaPedida } from './acciones/TiradaPedida';
import { NuevaVotacion, TarjetaVotacion } from './acciones/Votacion';

const ok = async (): Promise<Respuesta> => ({ ok: true });

/** Algo que otra parte de la pantalla deja listo en la caja: «usar» desde la mochila, tocar a un enemigo… */
export interface Borrador {
  clave: number;
  texto?: string;
  atacar?: string;
}

interface Props {
  estado: EstadoSala;
  esAnfitrion: boolean;
  tengoPersonaje: boolean;
  accion: (texto: string, ooc?: boolean) => Promise<Respuesta>;
  tirarPendiente: (id: string, inspiracion?: boolean) => Promise<Respuesta>;
  forzar: () => Promise<Respuesta>;
  reintentar: () => Promise<Respuesta>;
  iniciar: () => Promise<Respuesta>;
  reanudar?: () => Promise<Respuesta>;
  tirar?: (p: PeticionTirada) => Promise<Respuesta>;
  abrirVotacion?: (pregunta: string, opciones: string[]) => Promise<Respuesta>;
  votar?: (opcion: number) => Promise<Respuesta>;
  cerrarVotacion?: (cancelar?: boolean) => Promise<Respuesta>;
  ayudar?: (id: string) => Promise<Respuesta>;
  giro?: (texto: string) => Promise<Respuesta>;
  preparado?: (objeto: string) => Promise<Respuesta>;
  tomarBotin?: (indice: number, todo?: boolean) => Promise<Respuesta>;
  saltar?: (tema?: string) => Promise<Respuesta>;
  borrador?: Borrador | null;
  /** El teclado del celular está abierto: solo queda lo indispensable. */
  teclado?: boolean;
  /** Pantalla bajita (celular acostado): las acciones se acomodan junto a la caja. */
  bajita?: boolean;
}

type Herramienta = 'atacar' | 'magia' | 'objeto' | 'hablar' | 'buscar' | 'descansar' | 'dados' | 'mas' | Exclude<Extra, 'fuera'>;

const TITULOS: Record<Herramienta, [string, Icono, Familia]> = {
  atacar: ['Atacar', Swords, 'rubi'],
  magia: ['Magia y talentos', WandSparkles, 'violeta'],
  objeto: ['Usar un objeto', Backpack, 'brasa'],
  hablar: ['Hablar', MessageCircle, 'cielo'],
  buscar: ['Investigar', Search, 'turquesa'],
  descansar: ['Descansar', Tent, 'bosque'],
  dados: ['Tirar dados', Dices, 'violeta'],
  mas: ['Más cosas que puedes hacer', Ellipsis, 'piedra'],
  votar: ['Votar entre todos', Vote, 'cielo'],
  giro: ['Giro del destino', Orbit, 'violeta'],
  preparado: ['Ya lo tenía preparado', PackageCheck, 'brasa'],
  saltar: ['Saltar esto', ShieldAlert, 'rosa'],
};

/** Lo que solo se puede hacer con el héroe en pie. */
const DEL_HEROE: Herramienta[] = ['atacar', 'magia', 'objeto', 'hablar', 'buscar', 'descansar'];

/**
 * Lo que el jugador tiene a la mano debajo de la historia. Arriba, lo urgente (tirar, votar, a quién se
 * espera); en medio, qué se puede hacer; y siempre al final, la caja para escribir.
 */
export function BarraAcciones({
  estado,
  esAnfitrion,
  tengoPersonaje,
  accion,
  tirarPendiente,
  forzar,
  reintentar,
  iniciar,
  reanudar = ok,
  tirar = ok,
  abrirVotacion = ok,
  votar = ok,
  cerrarVotacion = ok,
  ayudar = ok,
  giro = ok,
  preparado = ok,
  tomarBotin = ok,
  saltar = ok,
  borrador,
  teclado = false,
  bajita = false,
}: Props) {
  const [panel, setPanel] = useState<Herramienta | null>(null);
  const [blanco, setBlanco] = useState<string | undefined>();
  const [verBotin, setVerBotin] = useState(false);
  const [texto, setTexto] = useState('');
  const [tono, setTono] = useState<Tono | null>(null);
  const [ooc, setOoc] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const caja = useRef<HTMLTextAreaElement>(null);
  const zona = useRef<HTMLDivElement>(null);

  const j = estado.juego;
  const { grupo, enemigos } = useMemo(() => actoresDe(estado), [estado]);
  const misTiradas = j.tiradasPendientes.filter((t) => t.jugadorId === estado.yo);
  const otrasTiradas = j.tiradasPendientes.filter((t) => t.jugadorId !== estado.yo);
  const yaActue = j.acciones.some((a) => a.jugadorId === estado.yo && !a.giro);
  const miPJ = estado.personajes.find((p) => p.jugadorId === estado.yo)?.personaje;
  const miActor = grupo.find((a) => a.soyYo);
  const puedoAyudar = tengoPersonaje && !j.combate && !yaActue && (miActor?.pv ?? 1) > 0;
  // Antes de empezar, en pausa o sin personaje, lo que se escribe es plática entre amigos.
  const fuera = ooc || !tengoPersonaje || !j.iniciada || estado.pausada;

  const turno = j.combate?.orden[j.combate.turno];
  const miTurno = !!turno && turno.id === miActor?.id;
  const esperando = j.iniciada && j.dm === 'libre' && !estado.pausada && j.acciones.length > 0 && !j.tiradasPendientes.length;
  const faltan = esperando ? grupo.filter((a) => a.espera) : [];
  const soloFaltoYo = faltan.length === 1 && faltan[0].soyYo;
  const conMagia = !!miPJ && (conjurosListos(miPJ).length > 0 || talentosDe(miPJ).length > 0);
  const lanzaConjuros = !!miPJ && conjurosListos(miPJ).length > 0;
  // Una cosa a la vez: con una votación sin contestar, los botones esperan.
  const faltaMiVoto = !!estado.votacion && tengoPersonaje && !(estado.yo in estado.votacion.votos);
  // Sin sentido, el héroe no hace nada: espera ayuda o su salvación de muerte.
  const caido = tengoPersonaje && j.iniciada && (miActor?.pv ?? 1) <= 0;
  const puedoJugar = tengoPersonaje && j.iniciada && !estado.pausada && !caido;
  const puedoActuar = puedoJugar && !ooc;
  const verIdeas = puedoActuar && !yaActue && !panel && !texto && !misTiradas.length && !estado.votacion && !teclado && !bajita && j.sugerencias.length > 0 && j.dm !== 'pensando' && (!turno || miTurno);

  async function ejecutar(f: () => Promise<Respuesta>) {
    setOcupado(true);
    const r = await f();
    setError(r.ok ? null : r.error);
    setOcupado(false);
    return r.ok;
  }

  /** Deja una frase lista en la caja. Solo abre el teclado si falta escribir algo. */
  function componer(t: string, enfocar = false) {
    setTexto(t);
    setOoc(false);
    setTono(null);
    setError(null);
    if (enfocar) requestAnimationFrame(() => caja.current?.focus());
  }

  async function mandar(crudo: string) {
    const t = crudo.trim();
    if (!t) return;
    const final = tono && !fuera ? `${tono}: «${t.replace(/[«»]/g, '"')}»` : t;
    // Se limpia al instante, sin esperar al servidor; si algo falla, lo escrito vuelve.
    const antes = { texto, tono };
    setTexto('');
    setTono(null);
    setPanel(null);
    setError(null);
    const r = await accion(final, fuera);
    if (r.ok) return;
    setTexto(antes.texto || crudo);
    setTono(antes.tono);
    setError(r.error);
  }

  const abrir = (h: Herramienta) => {
    setBlanco(undefined);
    setPanel((x) => (x === h ? null : h));
    if (h === 'hablar') {
      setTono((x) => (panel === 'hablar' ? null : (x ?? 'Digo')));
      setOoc(false);
      if (panel !== 'hablar') setTexto('');
    } else setTono(null);
    if (h === 'atacar' && panel !== 'atacar') {
      const vivos = enemigos.filter((e) => e.pv > 0);
      if (vivos.length === 1) empezarAtaque(vivos[0].id);
    }
  };

  /** Al elegir enemigo, la frase ya sale completa con el arma principal. */
  function empezarAtaque(id: string) {
    const e = enemigos.find((x) => x.id === id);
    if (!e) return;
    setBlanco(id);
    setPanel('atacar');
    componer(fraseAtaque(e, miPJ ? hojaDe(miPJ).ataques[0] : undefined));
  }

  useEffect(() => {
    if (!borrador || !puedoJugar || misTiradas.length) return;
    if (borrador.atacar) empezarAtaque(borrador.atacar);
    else if (borrador.texto) {
      setPanel(null);
      componer(borrador.texto, borrador.texto.endsWith(' '));
    }
  }, [borrador?.clave]);

  // La caja crece con lo que se escribe, hasta cinco renglones.
  useAltura(caja, texto);

  // Si toca tirar, se cierra todo; si el héroe ya no puede actuar (pausa, cayó), solo lo que necesita de él.
  useEffect(() => {
    if (!misTiradas.length) return;
    setPanel(null);
    zona.current?.scrollTo({ top: 0 });
  }, [misTiradas.length]);
  useEffect(() => {
    if (!puedoActuar) setPanel((x) => (x && DEL_HEROE.includes(x) ? null : x));
  }, [puedoActuar]);

  const teclas = (e: KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void mandar(texto);
    }
    if (e.key === 'Escape') {
      setPanel(null);
      setTono(null);
    }
  };

  const RAPIDAS: { id: Herramienta; nombre: string; Icono: Icono; familia: Familia; si: boolean }[] = [
    { id: 'atacar', nombre: 'Atacar', Icono: Swords, familia: 'rubi', si: true },
    { id: 'magia', nombre: lanzaConjuros ? 'Magia' : 'Talento', Icono: lanzaConjuros ? WandSparkles : Zap, familia: 'violeta', si: conMagia },
    { id: 'objeto', nombre: 'Objeto', Icono: Backpack, familia: 'brasa', si: true },
    { id: 'hablar', nombre: 'Hablar', Icono: MessageCircle, familia: 'cielo', si: true },
    { id: 'buscar', nombre: 'Buscar', Icono: Search, familia: 'turquesa', si: true },
    { id: 'descansar', nombre: 'Acampar', Icono: Tent, familia: 'bosque', si: true },
    { id: 'mas', nombre: 'Más', Icono: Ellipsis, familia: 'piedra', si: true },
  ];
  const rapidas = RAPIDAS.filter((x) => x.si);
  const verRapidas = puedoActuar && !teclado && !misTiradas.length && !faltaMiVoto;
  // «Saltar esto» vive en «Más» y nunca se esconde: sin los botones rápidos, «Más» pasa junto a la caja.
  const verMas = tengoPersonaje && j.iniciada && !verRapidas && !teclado && !ooc;
  const [tituloPanel, IconoPanel, familiaPanel] = panel ? TITULOS[panel] : TITULOS.mas;

  return (
    <div className={`relative z-10 flex ${bajita ? 'max-h-[88%]' : 'max-h-[72%]'} flex-none flex-col border-t-2 border-linea bg-white shadow-[0_-14px_30px_-22px_rgb(44_37_54/0.6)]`}>
      {/* Esta parte se desliza si no cabe; los botones y la caja de abajo siempre se ven. */}
      <div ref={zona} className="mx-auto flex min-h-0 w-full max-w-[48rem] flex-1 flex-col gap-2.5 overflow-x-hidden overflow-y-auto overscroll-contain px-3 pt-2.5 *:flex-none sm:px-5">
        {/* ---------- Lo urgente ---------- */}
        {estado.pausada && (
          <Aviso familia="cielo" Icono={Pause}>
            <div className="flex flex-wrap items-center gap-2">
              <span className="min-w-0 flex-1">
                <strong>Partida en pausa.</strong> Mientras, pueden platicar aquí.
              </span>
              {esAnfitrion && (
                <Boton tam="chico" disabled={ocupado} onClick={() => ejecutar(reanudar)}>
                  <Play className="fill-current" /> Reanudar
                </Boton>
              )}
            </div>
          </Aviso>
        )}
        {j.dm === 'pensando' && yaActue && (
          <p className="flex items-center gap-2 text-[0.95rem] font-bold text-amb-tinta" role="status">
            <Feather className="anim-pluma text-rubi" /> El DM está escribiendo lo que pasa…
          </p>
        )}
        {j.dm === 'error' && (
          <Aviso familia="rubi" Icono={TriangleAlert}>
            <div className="flex flex-wrap items-center gap-2">
              <span className="min-w-0 flex-1 basis-48 leading-snug">
                <strong>El DM no pudo responder</strong> ({j.error}). No se perdió nada.
              </span>
              <Boton variante="peligro" tam="chico" disabled={ocupado} onClick={() => ejecutar(reintentar)}>
                <RefreshCw className={ocupado ? 'anim-girar' : ''} /> Reintentar
              </Boton>
            </div>
          </Aviso>
        )}
        {j.dm === 'sin_presupuesto' && (
          <Aviso familia="rubi" Icono={Coins}>
            <div className="flex flex-wrap items-center gap-2">
              <span className="min-w-0 flex-1 basis-48">Se alcanzó el tope de gasto mensual (US${estado.gasto.tope}). El DM queda en pausa.</span>
              {esAnfitrion && (
                <Boton variante="peligro" tam="chico" disabled={ocupado} onClick={() => ejecutar(reintentar)}>
                  <RefreshCw /> Reintentar
                </Boton>
              )}
            </div>
          </Aviso>
        )}
        {!j.iniciada &&
          (esAnfitrion ? (
            <div className="space-y-1.5 text-center">
              <Boton tam="grande" className="destello w-full" disabled={ocupado || j.dm === 'pensando'} onClick={() => ejecutar(iniciar)}>
                <Swords /> Empezar la aventura
              </Boton>
              <p className="text-sm font-semibold text-tinta-3">Cuando todos tengan personaje, empieza cuando quieras.</p>
            </div>
          ) : (
            <Aviso Icono={Hourglass}>
              <strong>Falta que el anfitrión empiece la aventura.</strong> Mientras, pueden platicar aquí.
            </Aviso>
          ))}
        {esperando && !soloFaltoYo && (
          <div className="aviso fam-cielo flex flex-wrap items-center gap-2 px-3 py-2 text-[0.95rem] font-bold" role="status">
            {faltan.length ? <Hourglass className="text-cielo" /> : <CircleCheck className="text-bosque" />}
            <span className="min-w-0 flex-1">{faltan.length ? `El DM espera a: ${faltan.map((a) => a.jugador?.nombre ?? '?').join(', ')}` : 'Todos listos'}</span>
            <Boton variante="familia" tam="chico" disabled={ocupado} onClick={() => ejecutar(forzar)}>
              <FastForward /> Que siga el DM
            </Boton>
          </div>
        )}
        {(soloFaltoYo || miTurno) && !yaActue && !misTiradas.length && j.dm === 'libre' && !caido && !estado.pausada && !(bajita && panel) && (
          <p className="anim-subir flex items-center justify-center gap-2 rounded-2xl bg-oro px-3 py-1.5 text-center text-oro-tinta" role="status">
            <Play className="fill-current" />
            <span className="titulo text-xl font-bold">{miTurno ? '¡Es tu turno!' : 'Solo faltas tú'}</span>
          </p>
        )}
        {turno && !miTurno && j.dm !== 'pensando' && !j.tiradasPendientes.length && (
          <p className="flex items-center gap-2 text-[0.95rem] font-bold text-tinta-2">
            <Swords className="text-rubi" /> Turno de {turno.nombre}
          </p>
        )}
        {yaActue && turno && (
          <p className="flex items-center gap-2 text-sm font-bold text-bosque-tinta">
            <CircleCheck className="text-bosque" /> Ya mandaste tu acción
          </p>
        )}

        {caido && !misTiradas.length && <HeroeCaido estado={miPJ?.estado} enCombate={!!j.combate} />}
        {estado.votacion && (
          <TarjetaVotacion v={estado.votacion} estado={estado} puedeCerrar={esAnfitrion || estado.votacion.autorId === estado.yo} ocupado={ocupado} votar={(i) => ejecutar(() => votar(i))} cerrar={(cancelar) => ejecutar(() => cerrarVotacion(cancelar))} />
        )}
        {misTiradas.map((t) => (
          <TiradaPedida key={t.id} t={t} estado={estado} ocupado={ocupado} tirar={(insp) => ejecutar(() => tirarPendiente(t.id, insp))} />
        ))}
        {!teclado && !bajita && !misTiradas.length && otrasTiradas.map((t) => <TiradaAjena key={t.id} t={t} estado={estado} puedoAyudar={puedoAyudar} ocupado={ocupado} ayudar={() => ejecutar(() => ayudar(t.id))} />)}

        {/* Botín común: cada quien toma lo suyo. En el celular va plegado para no tapar la historia. */}
        {j.botin.length > 0 && !teclado && !bajita && (
          <section className="aviso fam-oro @container overflow-hidden" aria-label="Botín">
            <button type="button" onClick={() => setVerBotin((x) => !x)} aria-expanded={verBotin} className="flex w-full items-center gap-2.5 px-3 py-2 text-left sm:pointer-events-none">
              <span className="insignia" aria-hidden>
                <Coins />
              </span>
              <span className="min-w-0 flex-1 leading-tight">
                <strong className="titulo text-xl">Botín</strong> <span className="text-sm font-bold">({j.botin.reduce((n, o) => n + o.cantidad, 0)})</span>
                <span className="hidden text-sm font-semibold sm:inline"> · toma lo que quieras; si dos lo quieren, ¡voten!</span>
              </span>
              <span className="flex flex-none items-center gap-1 text-sm font-extrabold sm:hidden">
                {verBotin ? 'Ocultar' : 'Ver y tomar'} {verBotin ? <ChevronUp /> : <ChevronDown />}
              </span>
            </button>
            <ul className={`grid gap-1.5 px-3 pb-3 @2xl:grid-cols-2 ${verBotin ? '' : 'hidden sm:grid'}`}>
              {j.botin.map((o, i) => (
                <li key={`${o.nombre}-${i}`} className="flex items-center gap-2 rounded-xl bg-white py-1 pr-1 pl-3 text-tinta">
                  <span className="min-w-0 flex-1 truncate font-bold" title={o.descripcion}>
                    {o.cantidad > 1 ? `${o.cantidad} × ` : ''}
                    {o.nombre}
                  </span>
                  {tengoPersonaje && (
                    <>
                      <Boton tam="chico" disabled={ocupado} onClick={() => ejecutar(() => tomarBotin(i))}>
                        {o.cantidad > 1 ? 'Tomar 1' : 'Tomar'}
                      </Boton>
                      {o.cantidad > 1 && (
                        <Boton variante="secundario" tam="chico" disabled={ocupado} onClick={() => ejecutar(() => tomarBotin(i, true))}>
                          Todo
                        </Boton>
                      )}
                    </>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* ---------- Qué puedes hacer ---------- */}
        {panel && (
          <Panel
            key={panel}
            titulo={panel === 'magia' && !lanzaConjuros ? 'Tus talentos' : tituloPanel}
            Icono={IconoPanel}
            familia={familiaPanel}
            cerrar={() => {
              setPanel(null);
              setTono(null);
            }}
          >
            {panel === 'atacar' && <PanelAtacar key={blanco} p={miPJ} enemigos={enemigos} inicial={blanco} componer={componer} />}
            {panel === 'magia' && miPJ && <PanelMagia p={miPJ} enemigos={enemigos} aliados={grupo} componer={componer} />}
            {panel === 'objeto' && <PanelObjeto p={miPJ} aliados={grupo} componer={componer} />}
            {panel === 'hablar' && (
              <PanelHablar
                tono={tono ?? 'Digo'}
                elegir={(t) => {
                  setTono(t);
                  caja.current?.focus();
                }}
              />
            )}
            {panel === 'buscar' && <PanelBuscar componer={componer} />}
            {panel === 'descansar' && <PanelDescansar componer={componer} />}
            {panel === 'dados' && <BandejaDados tirar={tirar} />}
            {panel === 'mas' && (
              <PanelMas
                juego={j}
                yo={estado.yo}
                hayVotacion={!!estado.votacion}
                conPersonaje={tengoPersonaje}
                yaFuera={fuera}
                abrir={(x) => {
                  if (x === 'fuera') {
                    setOoc(true);
                    setPanel(null);
                    caja.current?.focus();
                  } else setPanel(x);
                }}
              />
            )}
            {panel === 'votar' && (
              <NuevaVotacion
                sugerencias={j.sugerencias}
                ocupado={ocupado}
                abrir={async (pregunta, opciones) => {
                  if (await ejecutar(() => abrirVotacion(pregunta, opciones))) setPanel(null);
                }}
              />
            )}
            {(panel === 'giro' || panel === 'saltar') && (
              <PanelFrase
                tipo={panel}
                ocupado={ocupado}
                enviar={async (v) => {
                  if (await ejecutar(() => (panel === 'giro' ? giro(v) : saltar(v || undefined)))) setPanel(null);
                }}
              />
            )}
            {panel === 'preparado' && (
              <PanelPreparado
                oro={miPJ?.oro ?? 0}
                ocupado={ocupado}
                enviar={async (o) => {
                  if (await ejecutar(() => preparado(o))) setPanel(null);
                }}
              />
            )}
          </Panel>
        )}

        {/* Ideas del DM: tocar una la escribe; la flecha la manda directo. */}
        {verIdeas && (
          <div className={`deslizable -mx-3 flex gap-2 px-3 pb-1 sm:mx-0 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0 ${verBotin && j.botin.length ? 'max-sm:hidden' : ''}`} aria-label="Ideas de qué hacer">
            {j.sugerencias.map((s) => (
              <div key={s} className="carta-tocable flex w-[15.5rem] flex-none items-stretch overflow-hidden sm:w-auto">
                <button type="button" onClick={() => componer(s)} className="flex min-w-0 flex-1 items-start gap-1.5 py-2 pl-2.5 text-left text-[0.9rem] leading-tight font-bold" title="Ponerla en la caja para editarla">
                  <Lightbulb className="mt-px size-4.5! text-[#dc9713]" />
                  <span className="line-clamp-3">{s}</span>
                </button>
                <button type="button" disabled={ocupado} onClick={() => void mandar(s)} className="flex w-9 flex-none items-center justify-center text-amb-2 hover:bg-amb-claro" aria-label={`Hacer esto: ${s}`} title="Hacer esto">
                  <SendHorizontal />
                </button>
              </div>
            ))}
          </div>
        )}

      </div>

      <div className="mx-auto flex w-full max-w-[48rem] flex-none flex-col gap-2 px-3 pt-2 pb-2.5 sm:px-5">
        {verRapidas && !bajita && (
          <div className={`-mx-1 grid sm:mx-0 sm:gap-2 ${panel ? 'max-sm:hidden' : ''}`} style={{ gridTemplateColumns: `repeat(${rapidas.length}, minmax(0, 1fr))` }} role="toolbar" aria-label="Acciones rápidas">
            {rapidas.map((x) => {
              const activa = panel === x.id;
              return (
                <button key={x.id} type="button" onClick={() => abrir(x.id)} aria-pressed={activa} className={`fam-${x.familia} group flex min-w-0 flex-col items-center gap-0.5 rounded-2xl py-1 transition-colors ${activa ? 'bg-[var(--f-claro)]' : 'hover:bg-[var(--f-claro)]'}`}>
                  <span className={`insignia size-9 shadow-[0_2px_0_var(--f-tinta)] transition-transform group-active:translate-y-0.5 group-active:shadow-none ${activa ? '-translate-y-0.5' : ''}`} aria-hidden>
                    <x.Icono />
                  </span>
                  <span className="max-w-full truncate text-[0.7rem] leading-tight font-extrabold tracking-tight sm:text-[0.8rem] sm:tracking-normal" style={{ color: 'var(--f-tinta)' }}>
                    {x.nombre}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {error && (
          <p role="alert" className="anim-subir flex items-center gap-2 text-[0.95rem] font-bold text-rubi">
            <TriangleAlert /> {error}
          </p>
        )}

        {/* ---------- La caja para escribir, siempre al final ---------- */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void mandar(texto);
          }}
          className="flex items-end gap-2"
        >
          <button type="button" onClick={() => abrir('dados')} aria-expanded={panel === 'dados'} aria-label="Dados" title="Tirar dados" className={`flex size-12 flex-none items-center justify-center rounded-2xl text-2xl transition-[transform,background-color] active:scale-90 ${panel === 'dados' ? 'bg-violeta text-white' : 'bg-violeta-claro text-violeta'}`}>
            <Dices />
          </button>
          {verMas && (
            <button type="button" onClick={() => abrir('mas')} aria-expanded={panel === 'mas'} aria-label="Más" title="Más cosas que puedes hacer" className={`fam-piedra flex size-12 flex-none items-center justify-center rounded-2xl text-2xl transition-[transform,background-color] active:scale-90 ${panel === 'mas' ? 'bg-[var(--f)] text-white' : 'bg-[var(--f-claro)] text-[var(--f-tinta)]'}`}>
              <Ellipsis />
            </button>
          )}
          {verRapidas && bajita && (
            <div className="flex flex-none gap-1 self-center max-[620px]:hidden" role="toolbar" aria-label="Acciones rápidas">
              {rapidas.map((x) => (
                <button key={x.id} type="button" onClick={() => abrir(x.id)} aria-pressed={panel === x.id} aria-label={x.nombre} title={x.nombre} className={`fam-${x.familia} insignia size-9.5 text-lg transition-transform active:scale-90 ${panel === x.id ? 'ring-3 ring-[var(--f-claro)]' : ''}`}>
                  <x.Icono />
                </button>
              ))}
            </div>
          )}
          <div className={`flex min-w-0 flex-1 items-end rounded-2xl border-2 bg-white transition-[border-color,box-shadow] focus-within:shadow-[0_0_0_4px_color-mix(in_oklab,var(--amb-2)_20%,transparent)] ${fuera ? 'border-dashed border-linea-2 focus-within:border-piedra' : tono ? 'border-cielo' : 'border-linea-2 focus-within:border-amb-2'}`}>
            {ooc && tengoPersonaje && j.iniciada && !estado.pausada && (
              <button type="button" onClick={() => setOoc(false)} className="fam-piedra pastilla my-2 ml-2 flex-none" aria-label="Volver a hablar como mi personaje" title="Volver a hablar como mi personaje">
                <MessagesSquare className="size-4!" /> Fuera del juego <X className="size-3.5!" />
              </button>
            )}
            {tono && !fuera && (
              <button
                type="button"
                onClick={() => {
                  setTono(null);
                  setPanel(null);
                }}
                className="fam-cielo pastilla my-2 ml-2 flex-none"
                aria-label="Dejar de hablar"
              >
                {tono} <X className="size-3.5!" />
              </button>
            )}
            <label htmlFor="que-haces" className="sr-only">
              ¿Qué haces?
            </label>
            <textarea
              id="que-haces"
              ref={caja}
              rows={1}
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              onKeyDown={teclas}
              maxLength={1000}
              enterKeyHint="send"
              autoComplete="off"
              placeholder={fuera ? 'Platica con la mesa…' : tono ? '¿Qué dices?' : miActor ? `¿Qué hace ${miActor.corto}?` : '¿Qué haces?'}
              className="max-h-34 min-h-11 min-w-0 flex-1 resize-none bg-transparent px-3 py-2.5 leading-snug outline-none"
            />
          </div>
          <button type="submit" disabled={!texto.trim()} aria-label="Enviar" className={`boton boton-primario size-12 flex-none rounded-2xl p-0 text-xl ${texto.trim() ? 'anim-latir' : ''}`}>
            <SendHorizontal />
          </button>
        </form>
      </div>
    </div>
  );
}

/** A 0 puntos de golpe: qué pasa y cuánto falta, en puntitos que se entienden sin saber la regla. */
function HeroeCaido({ estado, enCombate }: { estado?: Personaje['estado']; enCombate: boolean }) {
  const { exitos, fallos } = estado?.salvacionesMuerte ?? { exitos: 0, fallos: 0 };
  const tiene = (c: string) => estado?.condiciones.includes(c as never);
  const puntos = (nombre: string, n: number, color: string) => (
    <span className="flex items-center gap-1.5" role="img" aria-label={`${nombre}: ${n} de 3`}>
      {nombre}
      <span className="flex gap-1" aria-hidden>
        {[0, 1, 2].map((i) => (
          <span key={i} className={`size-3.5 rounded-full border-2 ${color} ${i < n ? 'bg-current' : 'bg-white'}`} />
        ))}
      </span>
    </span>
  );
  if (tiene('muerto'))
    return (
      <Aviso familia="rubi" Icono={Skull}>
        <strong>Tu héroe murió.</strong> Solo una magia poderosa puede traerlo de vuelta: platíquenlo con el DM.
      </Aviso>
    );
  if (tiene('estable'))
    return (
      <Aviso familia="bosque" Icono={HeartPulse}>
        <strong>Tu héroe está inconsciente, pero a salvo.</strong> Despierta cuando lo curen o descansen.
      </Aviso>
    );
  return (
    <Aviso familia="rubi" Icono={Skull}>
      <strong>Tu héroe está inconsciente.</strong> {enCombate ? 'Un aliado puede curarlo. En su turno se tira por su vida: con tres éxitos resiste.' : 'Un aliado puede curarlo o atender sus heridas; mientras, el DM no lo espera.'}
      {(enCombate || exitos + fallos > 0) && (
        <span className="mt-1.5 flex flex-wrap gap-x-5 gap-y-1 text-sm font-extrabold">
          {puntos('Éxitos', exitos, 'border-bosque text-bosque')}
          {puntos('Fallos', fallos, 'border-rubi text-rubi')}
        </span>
      )}
    </Aviso>
  );
}

const alMedir = typeof window === 'undefined' ? useEffect : useLayoutEffect;
function useAltura(ref: React.RefObject<HTMLTextAreaElement | null>, texto: string) {
  alMedir(() => {
    const t = ref.current;
    if (!t) return;
    t.style.height = 'auto';
    t.style.height = `${Math.min(136, t.scrollHeight)}px`;
  }, [texto]);
}
