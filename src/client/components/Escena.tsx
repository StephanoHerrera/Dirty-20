import { useRef, useState, type PointerEvent as PE } from 'react';
import type { EstadoSala } from '../../shared/types';
import type { Imagen } from '../../shared/imagenes';
import { urlImagen } from '../api';
import { ICONO_TIPO } from './Biblioteca';

interface Ficha {
  id: string;
  nombre: string;
  color: string;
  imagen?: string;
  monstruo: boolean;
  caido: boolean;
}

/** Imagen o mapa de la escena actual. Si no hay, un ícono y el lugar. */
export function Escena({ estado, moverFicha }: { estado: EstadoSala; moverFicha: (mapa: string, id: string, x: number, y: number) => void }) {
  const [abierta, setAbierta] = useState(true);
  const id = estado.juego.escena.imagenId;
  const imagen = estado.imagenes.find((i) => i.id === id);

  return (
    <div className="border-b border-stone-800 bg-stone-900/50">
      <div className="flex items-center gap-2 px-4 py-2">
        <div className="min-w-0 flex-1">
          <p className="truncate font-serif text-lg text-amber-100">📍 {estado.juego.escena.lugar}</p>
          {estado.juego.escena.objetivo && <p className="truncate text-sm text-stone-300">🎯 {estado.juego.escena.objetivo}</p>}
        </div>
        {imagen && (
          <button onClick={() => setAbierta(!abierta)} className="rounded px-2 py-1 text-sm text-stone-300 hover:bg-stone-800" aria-expanded={abierta}>
            {abierta ? 'Ocultar' : `Ver ${imagen.tipo === 'mapa' ? 'mapa' : 'imagen'}`}
          </button>
        )}
      </div>
      {abierta && imagen && (imagen.tipo === 'mapa' ? <Mapa estado={estado} mapa={imagen} moverFicha={moverFicha} /> : <ImagenEscena imagen={imagen} />)}
      {abierta && id && !imagen && <Hueco texto="Imagen no disponible" />}
    </div>
  );
}

function Hueco({ texto }: { texto: string }) {
  return <div className="mx-4 mb-3 flex h-24 items-center justify-center rounded-xl bg-stone-800 text-stone-400">🖼️ {texto}</div>;
}

function ImagenEscena({ imagen }: { imagen: Imagen }) {
  const [grande, setGrande] = useState(false);
  const [fallo, setFallo] = useState(false);
  if (fallo) return <Hueco texto={`${ICONO_TIPO[imagen.tipo]} ${imagen.nombre}`} />;
  return (
    <figure className="px-4 pb-3">
      <button type="button" onClick={() => setGrande(!grande)} className="block w-full" aria-label={grande ? 'Reducir imagen' : 'Ampliar imagen'}>
        <img
          src={urlImagen(imagen.id)}
          alt={imagen.descripcion || imagen.nombre}
          onError={() => setFallo(true)}
          className={`mx-auto rounded-xl object-contain ${grande ? 'max-h-[70vh]' : 'max-h-56'}`}
        />
      </button>
      <figcaption className="mt-1 text-center text-sm text-stone-400">{imagen.nombre}</figcaption>
    </figure>
  );
}

/** Mapa con zoom, arrastre y fichas movibles que se sincronizan con toda la mesa. */
export function Mapa({ estado, mapa, moverFicha }: { estado: EstadoSala; mapa: Imagen; moverFicha: (mapa: string, id: string, x: number, y: number) => void }) {
  const [vista, setVista] = useState({ x: 0, y: 0, z: 1 });
  const [arrastre, setArrastre] = useState<{ id: string; x: number; y: number } | null>(null);
  const capa = useRef<HTMLDivElement>(null);
  const punteros = useRef(new Map<number, { x: number; y: number }>());
  const pinza = useRef<number | null>(null);

  const fichas: Ficha[] = [
    ...estado.personajes.map((p) => {
      const j = estado.jugadores.find((x) => x.id === p.jugadorId);
      return { id: p.id, nombre: p.personaje.nombre, color: j?.color ?? '#fbbf24', imagen: p.personaje.identidad.imagen, monstruo: false, caido: (p.personaje.estado?.pv ?? 1) === 0 };
    }),
    ...estado.juego.monstruos.map((m) => ({ id: m.id, nombre: m.nombre, color: '#ef4444', monstruo: true, caido: m.pv <= 0 })),
  ];
  const guardadas = estado.fichas[mapa.id] ?? {};
  const pjs = fichas.filter((f) => !f.monstruo);
  const mons = fichas.filter((f) => f.monstruo);
  const posicion = (f: Ficha) => {
    if (arrastre?.id === f.id) return arrastre;
    if (guardadas[f.id]) return guardadas[f.id];
    // Posición inicial: el grupo abajo a la izquierda y los enemigos arriba a la derecha.
    const i = f.monstruo ? mons.indexOf(f) : pjs.indexOf(f);
    return f.monstruo ? { x: 0.9 - (i % 5) * 0.07, y: 0.12 + Math.floor(i / 5) * 0.1 } : { x: 0.1 + (i % 5) * 0.07, y: 0.88 - Math.floor(i / 5) * 0.1 };
  };

  /** Convierte un punto de pantalla a coordenadas 0–1 sobre el mapa. */
  const aMapa = (cx: number, cy: number) => {
    const r = capa.current!.getBoundingClientRect();
    return { x: Math.min(1, Math.max(0, (cx - r.left) / r.width)), y: Math.min(1, Math.max(0, (cy - r.top) / r.height)) };
  };
  const zoom = (factor: number) => setVista((v) => ({ ...v, z: Math.min(4, Math.max(0.5, v.z * factor)) }));

  function abajoFondo(e: PE<HTMLDivElement>) {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    punteros.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
  }
  function moverFondo(e: PE<HTMLDivElement>) {
    const prev = punteros.current.get(e.pointerId);
    if (!prev) return;
    punteros.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (punteros.current.size === 2) {
      // Pellizcar para hacer zoom en el celular.
      const [a, b] = [...punteros.current.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinza.current) zoom(d / pinza.current);
      pinza.current = d;
      return;
    }
    setVista((v) => ({ ...v, x: v.x + e.clientX - prev.x, y: v.y + e.clientY - prev.y }));
  }
  function arribaFondo(e: PE<HTMLDivElement>) {
    punteros.current.delete(e.pointerId);
    if (punteros.current.size < 2) pinza.current = null;
  }

  return (
    <div className="px-4 pb-3">
      <div
        className="relative h-[45vh] touch-none overflow-hidden rounded-xl bg-stone-950 select-none"
        onPointerDown={abajoFondo}
        onPointerMove={moverFondo}
        onPointerUp={arribaFondo}
        onPointerCancel={arribaFondo}
        onWheel={(e) => zoom(e.deltaY < 0 ? 1.15 : 1 / 1.15)}
        aria-label={`Mapa: ${mapa.nombre}`}
        role="application"
      >
        <div className="absolute top-1/2 left-1/2 w-full" style={{ transform: `translate(-50%, -50%) translate(${vista.x}px, ${vista.y}px) scale(${vista.z})` }}>
          <div ref={capa} className="relative">
            <img src={urlImagen(mapa.id)} alt={mapa.descripcion || mapa.nombre} draggable={false} className="block w-full" />
            {fichas.map((f) => {
              const p = posicion(f);
              return (
                <button
                  key={f.id}
                  type="button"
                  title={`${f.nombre} (usa las flechas para moverla)`}
                  aria-label={`Ficha de ${f.nombre}`}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                    setArrastre({ id: f.id, ...p });
                  }}
                  onPointerMove={(e) => arrastre?.id === f.id && setArrastre({ id: f.id, ...aMapa(e.clientX, e.clientY) })}
                  onPointerUp={(e) => {
                    e.stopPropagation();
                    if (arrastre?.id === f.id) moverFicha(mapa.id, f.id, arrastre.x, arrastre.y);
                    setArrastre(null);
                  }}
                  onKeyDown={(e) => {
                    const paso = { ArrowLeft: [-0.02, 0], ArrowRight: [0.02, 0], ArrowUp: [0, -0.02], ArrowDown: [0, 0.02] }[e.key];
                    if (!paso) return;
                    e.preventDefault();
                    moverFicha(mapa.id, f.id, Math.min(1, Math.max(0, p.x + paso[0])), Math.min(1, Math.max(0, p.y + paso[1])));
                  }}
                  className={`absolute flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 cursor-grab items-center justify-center overflow-hidden rounded-full border-2 bg-stone-900 text-xs font-bold shadow-lg active:cursor-grabbing ${f.caido ? 'opacity-40 grayscale' : ''}`}
                  style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%`, borderColor: f.color, color: f.color, transform: `translate(-50%, -50%) scale(${1 / vista.z})` }}
                >
                  {f.imagen ? (
                    <img src={urlImagen(f.imagen, true)} alt="" draggable={false} className="h-full w-full object-cover" onError={(e) => (e.currentTarget.style.display = 'none')} />
                  ) : (
                    f.nombre.split(/\s+/).filter((w) => /^\p{L}/u.test(w)).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || (f.monstruo ? '👹' : '?')
                  )}
                </button>
              );
            })}
          </div>
        </div>
        <div className="absolute right-2 bottom-2 flex gap-1">
          <button type="button" onClick={() => zoom(1.25)} className="h-8 w-8 rounded bg-stone-800/90 hover:bg-stone-700" aria-label="Acercar">
            +
          </button>
          <button type="button" onClick={() => zoom(0.8)} className="h-8 w-8 rounded bg-stone-800/90 hover:bg-stone-700" aria-label="Alejar">
            −
          </button>
          <button type="button" onClick={() => setVista({ x: 0, y: 0, z: 1 })} className="h-8 rounded bg-stone-800/90 px-2 text-xs hover:bg-stone-700" aria-label="Centrar mapa">
            Centrar
          </button>
        </div>
      </div>
      <p className="mt-1 text-xs text-stone-400">Arrastra para mover el mapa o las fichas; rueda o pellizca para hacer zoom.</p>
    </div>
  );
}
