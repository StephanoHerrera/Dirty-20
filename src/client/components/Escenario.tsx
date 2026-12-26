import { useEffect, useState, type ReactNode } from 'react';
import { ChevronDown, ChevronUp, Copy, Check, Images, Map as IconoMapa, MapPin, Maximize2, Menu, Minimize2, Share2, Target, UserPlus } from 'lucide-react';
import type { EstadoSala } from '../../shared/types';
import type { Imagen } from '../../shared/imagenes';
import type { EstadoJuego } from '../../shared/juego';
import { urlImagen } from '../api';
import { actoresDe, type Actor } from '../actores';
import type { Ambiente } from '../ambiente';
import type { Familia, Icono } from '../iconos';
import { Boton, Ventana } from '../ui';
import { Grupo } from './Grupo';
import { Mapa } from './Mapa';
import { Medalla } from './Medalla';
import { Paisaje } from './Paisaje';

/**
 * El escenario: dónde están y quiénes están ahí. Es el paisaje del lugar (o la imagen que se muestra
 * a la mesa) con los héroes de un lado y los enemigos del otro. En el celular es una franja arriba;
 * en la computadora, la columna izquierda.
 */

type Mover = (mapa: string, id: string, x: number, y: number) => void;

function imagenEnEscena(estado: EstadoSala): Imagen | undefined {
  const { imagenId, fondoId } = estado.juego.escena;
  const buscar = (id?: string) => estado.imagenes.find((i) => i.id === id);
  // Si nadie está mostrando nada, se ve el fondo fijo del lugar.
  return buscar(imagenId) ?? buscar(fondoId);
}

/* ---------- Relojes de amenaza ---------- */

/** Reloj de segmentos: se llena como una rebanada más de pastel cada vez que avanza. */
function RelojAmenaza({ r }: { r: EstadoJuego['relojes'][number] }) {
  const lleno = r.actual >= r.total;
  const punto = (i: number, radio: number) => {
    const a = (i / r.total) * Math.PI * 2 - Math.PI / 2;
    return `${(50 + Math.cos(a) * radio).toFixed(2)} ${(50 + Math.sin(a) * radio).toFixed(2)}`;
  };
  return (
    <span
      className={`inline-flex max-w-full items-center gap-1.5 rounded-full border-2 border-white bg-white/95 py-0.5 pr-2.5 pl-0.5 text-[0.8rem] leading-tight font-extrabold shadow-[0_3px_8px_-3px_rgb(44_37_54/0.6)] ${lleno ? 'anim-latir text-rubi-tinta' : 'text-brasa-tinta'}`}
      role="img"
      aria-label={`${r.nombre}: ${r.actual} de ${r.total}`}
      title={`${r.nombre}: ${r.actual} de ${r.total}. Cuando se llena, pasa.`}
    >
      <svg viewBox="0 0 100 100" className="size-8 flex-none" aria-hidden>
        <circle cx="50" cy="50" r="45" fill="#fff" stroke={lleno ? '#b4233a' : '#c44f12'} strokeWidth="9" />
        {Array.from({ length: r.total }, (_, i) => (
          <path
            key={i}
            d={`M50 50L${punto(i, 41)}A41 41 0 0 1 ${punto(i + 1, 41)}z`}
            fill={i < r.actual ? (lleno ? '#b4233a' : '#d9541a') : '#fff'}
            stroke={i < r.actual ? '#fff' : '#f0b893'}
            strokeWidth={lleno ? 0 : 5}
            className="transition-[fill] duration-500"
          />
        ))}
        {lleno && <path d="M50 22v32M50 72v5" stroke="#fff" strokeWidth="13" strokeLinecap="round" />}
      </svg>
      <span className="truncate">{r.nombre}</span>
    </span>
  );
}

/* ---------- Partes ---------- */

function Fondo({ ambiente, imagen }: { ambiente: Ambiente; imagen?: Imagen }) {
  const [fallo, setFallo] = useState<string | null>(null);
  if (!imagen || fallo === imagen.id) return <Paisaje ambiente={ambiente} />;
  return (
    <div className="absolute inset-0 overflow-hidden bg-amb" key={imagen.id}>
      <img src={urlImagen(imagen.id)} alt={imagen.descripcion || imagen.nombre} onError={() => setFallo(imagen.id)} className={`anim-aparecer size-full object-cover ${imagen.tipo === 'mapa' ? '' : 'anim-ken-burns'}`} />
    </div>
  );
}

function TituloLugar({ lugar, objetivo, grande, conRelojes }: { lugar: string; objetivo: string; grande?: boolean; /** En pantallas bajitas, el objetivo le cede su lugar a los relojes. */ conRelojes?: boolean }) {
  return (
    <div className="min-w-0 flex-1 text-white [text-shadow:0_1px_0_var(--amb-hondo),0_2px_10px_var(--amb-hondo)]">
      <h2 className={`titulo flex items-start gap-1.5 ${grande ? 'text-[2rem]' : 'text-[1.6rem]'}`}>
        <MapPin className="mt-[0.12em] size-[0.8em]!" aria-hidden />
        <span className="line-clamp-2">{lugar}</span>
      </h2>
      {objetivo && (
        <p className={`${grande ? 'mt-1.5' : 'mt-0.5'} flex items-start gap-1.5 leading-snug font-bold ${grande ? 'text-[0.95rem]' : 'text-[0.85rem]'} ${conRelojes ? '[@media(max-height:740px)]:hidden' : ''}`}>
          <Target className="mt-[0.15em]" aria-hidden />
          <span className="line-clamp-2">{objetivo}</span>
        </p>
      )}
    </div>
  );
}

const velo = 'pointer-events-none absolute inset-x-0 top-0 h-28 bg-[linear-gradient(180deg,color-mix(in_oklab,var(--amb)_78%,transparent),transparent)]';

/** Una fila de fichas. `ancho` es lo que le toca a cada una: si son muchas, se achican para caber todas. */
function Fila({ actores, ancho, lado, tocar }: { actores: Actor[]; ancho: number; lado: 'izq' | 'der'; tocar: (a: Actor) => void }) {
  const tam = Math.min(52, ancho - 3);
  return (
    <ul className={`flex min-w-0 items-end ${lado === 'der' ? 'justify-end' : ''}`}>
      {actores.map((a) => (
        <li key={a.id} className={`relative flex justify-center ${a.enTurno ? 'anim-brincar z-10' : ''}`} style={{ width: ancho }}>
          <Medalla a={a} tam={a.enTurno ? tam + 3 : tam} ancho={ancho} onClick={() => tocar(a)} />
        </li>
      ))}
    </ul>
  );
}

/* ---------- Celular: franja arriba ---------- */

export function EscenarioFranja({
  estado,
  ambiente,
  moverFicha,
  compacta,
  seccion,
  plegada,
  plegar,
  abrirMenu,
  tocarEnemigo,
}: {
  estado: EstadoSala;
  ambiente: Ambiente;
  moverFicha: Mover;
  /** Solo la barra: en las otras secciones, o con el teclado abierto. */
  compacta: boolean;
  /** Fuera de la aventura, la barra lleva el nombre y el color de la sección. */
  seccion?: { nombre: string; Icono: Icono; familia: Familia };
  plegada: boolean;
  plegar: () => void;
  abrirMenu: () => void;
  tocarEnemigo: (a: Actor) => void;
}) {
  const [verGrupo, setVerGrupo] = useState(false);
  const [verImagen, setVerImagen] = useState(false);
  const { lugar, objetivo } = estado.juego.escena;
  const { grupo, enemigos } = actoresDe(estado);
  const imagen = imagenEnEscena(estado);
  const baja = compacta || plegada;
  // Cuánto le toca a cada ficha para que quepan héroes y enemigos en el ancho de la pantalla.
  const pantalla = typeof window === 'undefined' ? 390 : innerWidth;
  const ancho = Math.max(34, Math.min(62, Math.floor((pantalla - 40) / Math.max(1, grupo.length + enemigos.length))));
  const sinEmpezar = !estado.juego.iniciada;

  // Si quitan el mapa, se cierra su ventana.
  const mapaId = imagen?.tipo === 'mapa' ? imagen.id : undefined;
  useEffect(() => {
    if (!mapaId) setVerImagen(false);
  }, [mapaId]);

  return (
    <header className={`relative flex-none overflow-hidden transition-[height] duration-300 ease-out ${baja ? 'h-15' : 'h-[clamp(168px,25dvh,250px)]'}`}>
      {seccion ? <div className={`fam-${seccion.familia} absolute inset-0 bg-[var(--f)]`} /> : baja ? <div className="barra-mesa absolute inset-0" /> : <Fondo ambiente={ambiente} imagen={imagen} />}
      {!baja && <div className={velo} />}
      <div className={`absolute inset-x-0 top-0 flex gap-2 pr-2 pl-3 ${baja ? 'h-full items-center' : 'pt-2.5'}`}>
        {baja ? (
          <>
            <h2 className="titulo flex min-w-0 flex-1 items-center gap-2 text-white">
              {seccion && <seccion.Icono className="size-6!" />}
              <span className={`truncate ${seccion ? 'text-[1.6rem]' : 'text-[1.35rem]'}`}>{seccion?.nombre ?? (sinEmpezar ? estado.campana.nombre : lugar)}</span>
            </h2>
            <button type="button" onClick={() => setVerGrupo(true)} className="flex flex-none items-center rounded-full py-1 pl-2" aria-label="Ver al grupo">
              {(enemigos.length ? [...grupo, ...enemigos.filter((e) => e.pv > 0)] : grupo).slice(0, 5).map((a) => (
                <span key={a.id} className="-ml-2">
                  <Medalla a={{ ...a, condiciones: [], inspirado: false, concentracion: undefined, actuo: false, espera: false }} tam={34} nombre={false} />
                </span>
              ))}
            </button>
          </>
        ) : (
          <TituloLugar lugar={sinEmpezar ? estado.campana.nombre : lugar} objetivo={sinEmpezar ? 'La aventura está por empezar' : objetivo} conRelojes={estado.juego.relojes.length > 0 || !!imagen} />
        )}
        <div className="flex flex-none gap-1.5">
          {!compacta && (
            <button type="button" onClick={plegar} className="redondo bg-white/20 text-white backdrop-saturate-150 hover:bg-white/35" aria-expanded={!plegada} aria-label={plegada ? 'Mostrar el escenario' : 'Ocultar el escenario'}>
              {plegada ? <ChevronDown /> : <ChevronUp />}
            </button>
          )}
          <button type="button" onClick={abrirMenu} className="redondo bg-white text-amb-tinta shadow-[0_2px_0_rgb(44_37_54/0.25)]" aria-label="Menú">
            <Menu />
          </button>
        </div>
      </div>

      {!baja && (
        <div className="absolute inset-x-0 bottom-0 px-3 pb-2">
          <div className="mb-1.5 flex flex-wrap items-center justify-end gap-1.5">
            {estado.juego.relojes.map((r) => (
              <RelojAmenaza key={r.nombre} r={r} />
            ))}
            {imagen && (
              <button type="button" onClick={() => setVerImagen(true)} className="pastilla min-h-8 border-2 border-white bg-amb px-3 text-white shadow-[0_3px_8px_-3px_rgb(44_37_54/0.6)]">
                {imagen.tipo === 'mapa' ? <IconoMapa /> : <Maximize2 />}
                {imagen.tipo === 'mapa' ? 'Abrir mapa' : 'Ampliar'}
              </button>
            )}
          </div>
          <div className="flex items-end justify-between gap-2">
            <Fila actores={grupo} ancho={ancho} lado="izq" tocar={() => setVerGrupo(true)} />
            {enemigos.length > 0 && <Fila actores={enemigos} ancho={ancho} lado="der" tocar={(a) => (a.pv > 0 ? tocarEnemigo(a) : setVerGrupo(true))} />}
          </div>
        </div>
      )}

      {verGrupo && (
        <Ventana titulo={estado.juego.combate ? `Combate · ronda ${estado.juego.combate.ronda}` : 'El grupo'} familia={estado.juego.combate ? 'rubi' : 'amb'} cerrar={() => setVerGrupo(false)}>
          <Grupo estado={estado} sinTitulo />
        </Ventana>
      )}
      {verImagen && imagen && <VerImagen estado={estado} imagen={imagen} moverFicha={moverFicha} cerrar={() => setVerImagen(false)} />}
    </header>
  );
}

/** La imagen o el mapa en grande. El mapa se puede mover, acercar y jugar con las fichas. */
function VerImagen({ estado, imagen, moverFicha, cerrar }: { estado: EstadoSala; imagen: Imagen; moverFicha: Mover; cerrar: () => void }) {
  return (
    <Ventana titulo={imagen.nombre} Icono={imagen.tipo === 'mapa' ? IconoMapa : Images} familia="turquesa" ancho="72rem" cerrar={cerrar} sinMargen>
      {imagen.tipo === 'mapa' ? (
        <Mapa estado={estado} mapa={imagen} moverFicha={moverFicha} alto="h-[72dvh]" />
      ) : (
        <img src={urlImagen(imagen.id)} alt={imagen.descripcion || imagen.nombre} className="mx-auto max-h-[80dvh] w-full object-contain" />
      )}
    </Ventana>
  );
}

/* ---------- Computadora: columna izquierda ---------- */

export function EscenarioColumna({
  estado,
  ambiente,
  moverFicha,
  amplio,
  ampliar,
  enlace,
  tocarEnemigo,
}: {
  estado: EstadoSala;
  ambiente: Ambiente;
  moverFicha: Mover;
  amplio: boolean;
  ampliar: () => void;
  enlace: string | null;
  tocarEnemigo: (a: Actor) => void;
}) {
  const { lugar, objetivo } = estado.juego.escena;
  const imagen = imagenEnEscena(estado);
  const mapa = imagen?.tipo === 'mapa' ? imagen : undefined;
  const sinEmpezar = !estado.juego.iniciada;
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className={`relative flex-none overflow-hidden ${amplio ? 'h-[62%]' : 'h-[clamp(190px,36%,330px)]'} transition-[height] duration-300`}>
        {mapa && amplio ? <Mapa estado={estado} mapa={mapa} moverFicha={moverFicha} alto="h-full" /> : <Fondo ambiente={ambiente} imagen={imagen} />}
        {!(mapa && amplio) && <div className={`${velo} h-36!`} />}
        <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start gap-2 p-4">
          {!(mapa && amplio) && <TituloLugar lugar={sinEmpezar ? estado.campana.nombre : lugar} objetivo={sinEmpezar ? 'La aventura está por empezar' : objetivo} grande />}
        </div>
        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-wrap items-end gap-1.5 p-3">
          {estado.juego.relojes.map((r) => (
            <RelojAmenaza key={r.nombre} r={r} />
          ))}
          {imagen && (
            <button type="button" onClick={ampliar} className="boton boton-chico boton-ambiente pointer-events-auto ml-auto">
              {amplio ? <Minimize2 /> : mapa ? <IconoMapa /> : <Maximize2 />} {amplio ? 'Reducir' : mapa ? 'Abrir mapa' : 'Ampliar'}
            </button>
          )}
        </div>
      </div>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-3">
        <Grupo estado={estado} tocarEnemigo={tocarEnemigo} />
        {enlace && <Invitar enlace={enlace} />}
      </div>
    </div>
  );
}

/** El enlace de la mesa: se copia, y en el celular se manda directo por WhatsApp o lo que usen. */
export function EnlaceInvitacion({ enlace }: { enlace: string }) {
  const [copiado, setCopiado] = useState(false);
  const [compartir] = useState(() => typeof window !== 'undefined' && 'share' in navigator && matchMedia('(pointer: coarse)').matches);
  return (
    <div className="space-y-2.5">
      {compartir && (
        <Boton className="w-full" onClick={() => void navigator.share({ title: 'Dirty 20', text: 'Te invito a mi mesa de rol:', url: enlace }).catch(() => {})}>
          <Share2 /> Mandar la invitación
        </Boton>
      )}
      <div className="flex gap-2">
        <input readOnly value={enlace} className="campo min-h-9 flex-1 truncate py-1 text-sm!" onFocus={(e) => e.target.select()} aria-label="Enlace de invitación" />
        <Boton
          variante={copiado ? 'familia' : 'secundario'}
          tam="chico"
          className="fam-bosque"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(enlace);
              setCopiado(true);
              setTimeout(() => setCopiado(false), 2000);
            } catch {
              /* se puede copiar a mano */
            }
          }}
        >
          {copiado ? <Check /> : <Copy />}
          {copiado ? '¡Copiado!' : 'Copiar'}
        </Boton>
      </div>
    </div>
  );
}

export function Invitar({ enlace, children }: { enlace: string; children?: ReactNode }) {
  return (
    <section className="carta space-y-2 p-3">
      <h3 className="flex items-center gap-2 font-extrabold">
        <UserPlus className="text-bosque" /> Invita a tus amigos
      </h3>
      <EnlaceInvitacion enlace={enlace} />
      {children}
    </section>
  );
}
