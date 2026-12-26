import { useEffect, useRef, useState, type PointerEvent as PE } from 'react';
import { LocateFixed, Minus, Plus } from 'lucide-react';
import type { EstadoSala } from '../../shared/types';
import type { Imagen } from '../../shared/imagenes';
import { urlImagen } from '../api';
import { COLOR_ENEMIGO, nombreCorto } from '../actores';
import { monstruoPorId } from '../../shared/monstruos';
import { Escudo } from './Medalla';

interface Ficha {
  id: string;
  nombre: string;
  color: string;
  imagen?: string;
  clase?: string;
  criatura?: string;
  monstruo: boolean;
  caido: boolean;
}

/** Mapa con zoom, arrastre y fichas movibles que se sincronizan con toda la mesa. */
export function Mapa({ estado, mapa, moverFicha, alto = 'h-[45vh]' }: { estado: EstadoSala; mapa: Imagen; moverFicha: (mapa: string, id: string, x: number, y: number) => void; alto?: string }) {
  const [vista, setVista] = useState({ x: 0, y: 0, z: 1 });
  const caja = useRef<HTMLDivElement>(null);
  const [arrastre, setArrastre] = useState<{ id: string; x: number; y: number } | null>(null);
  const capa = useRef<HTMLDivElement>(null);
  const punteros = useRef(new Map<number, { x: number; y: number }>());
  const pinza = useRef<number | null>(null);

  const fichas: Ficha[] = [
    ...estado.personajes.map((p) => {
      const j = estado.jugadores.find((x) => x.id === p.jugadorId);
      return { id: p.id, nombre: p.personaje.nombre, color: j?.color ?? '#f59e0b', imagen: p.personaje.identidad.imagen, clase: p.personaje.clase, monstruo: false, caido: (p.personaje.estado?.pv ?? 1) === 0 };
    }),
    ...estado.juego.monstruos.map((m) => ({ id: m.id, nombre: m.nombre, color: COLOR_ENEMIGO, criatura: monstruoPorId.get(m.monstruoId)?.tipo ?? 'humanoide', monstruo: true, caido: m.pv <= 0 })),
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

  /** Acerca y mueve la vista para que se vean todas las fichas, lo más grande posible. */
  function encuadrar() {
    const r = caja.current?.getBoundingClientRect();
    if (!r?.width || !mapa.ancho || !mapa.alto || !fichas.length) return setVista({ x: 0, y: 0, z: 1 });
    const alto = (r.width * mapa.alto) / mapa.ancho;
    const xs = fichas.map((f) => posicion(f).x * r.width);
    const ys = fichas.map((f) => posicion(f).y * alto);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const z = Math.min(2.4, Math.max(0.6, Math.min((r.width - 90) / Math.max(60, x1 - x0), (r.height - 130) / Math.max(60, y1 - y0))));
    setVista({ x: -((x0 + x1) / 2 - r.width / 2) * z, y: -((y0 + y1) / 2 - alto / 2) * z, z });
  }
  // Mientras nadie lo mueva, el mapa se vuelve a encuadrar si cambia su hueco (al abrirlo o girar el teléfono).
  const movido = useRef(false);
  const alCambiar = useRef(encuadrar);
  alCambiar.current = encuadrar;
  useEffect(() => {
    movido.current = false;
    const ojo = new ResizeObserver(() => !movido.current && alCambiar.current());
    ojo.observe(caja.current!);
    return () => ojo.disconnect();
  }, [mapa.id, mapa.ancho, mapa.alto]);

  /** Convierte un punto de pantalla a coordenadas 0–1 sobre el mapa. */
  const aMapa = (cx: number, cy: number) => {
    const r = capa.current!.getBoundingClientRect();
    return { x: Math.min(1, Math.max(0, (cx - r.left) / r.width)), y: Math.min(1, Math.max(0, (cy - r.top) / r.height)) };
  };
  const zoom = (factor: number) => {
    movido.current = true;
    setVista((v) => ({ ...v, z: Math.min(4, Math.max(0.5, v.z * factor)) }));
  };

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
    movido.current = true;
    setVista((v) => ({ ...v, x: v.x + e.clientX - prev.x, y: v.y + e.clientY - prev.y }));
  }
  function arribaFondo(e: PE<HTMLDivElement>) {
    punteros.current.delete(e.pointerId);
    if (punteros.current.size < 2) pinza.current = null;
  }

  return (
    <div className={`relative ${alto}`}>
      <div
        ref={caja}
        className="relative h-full touch-none overflow-hidden bg-amb-claro select-none"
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
                    movido.current = true;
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
                  className={`absolute size-10 cursor-grab rounded-full border-[3px] bg-white p-0 shadow-[0_3px_8px_rgb(44_37_54/0.45)] active:cursor-grabbing ${arrastre?.id === f.id ? 'z-20' : 'transition-[left,top] duration-300'} ${f.caido ? 'opacity-50 grayscale' : ''}`}
                  style={{ ['--jugador' as string]: f.color, left: `${p.x * 100}%`, top: `${p.y * 100}%`, borderColor: `color-mix(in oklab, ${f.color} 82%, #2c2536)`, transform: `translate(-50%, -50%) scale(${(arrastre?.id === f.id ? 1.25 : 1) / vista.z})` }}
                >
                  <span className="block size-full overflow-hidden rounded-full text-sm">
                    {f.imagen ? (
                      <img src={urlImagen(f.imagen, true)} alt="" draggable={false} className="size-full object-cover" onError={(e) => (e.currentTarget.style.display = 'none')} />
                    ) : (
                      <Escudo nombre={f.nombre} clase={f.clase} criatura={f.criatura} />
                    )}
                  </span>
                  <span className="absolute top-full left-1/2 mt-0.5 -translate-x-1/2 rounded-full bg-white/95 px-1.5 text-[0.68rem] leading-[1.05rem] font-extrabold whitespace-nowrap text-tinta">{nombreCorto(f.nombre)}</span>
                </button>
              );
            })}
          </div>
        </div>
        {/* Sin avisarle al mapa: si captura el puntero, el ratón nunca llega a hacer clic en el botón. */}
        <div className="absolute top-3 right-3 flex flex-col gap-1.5" onPointerDown={(e) => e.stopPropagation()}>
          <button type="button" onClick={() => zoom(1.25)} className="redondo border-2 border-linea-2 bg-white" aria-label="Acercar">
            <Plus />
          </button>
          <button type="button" onClick={() => zoom(0.8)} className="redondo border-2 border-linea-2 bg-white" aria-label="Alejar">
            <Minus />
          </button>
          <button
            type="button"
            onClick={() => {
              movido.current = false;
              encuadrar();
            }}
            className="redondo border-2 border-linea-2 bg-white"
            aria-label="Centrar mapa"
          >
            <LocateFixed />
          </button>
        </div>
        <p className="pointer-events-none absolute bottom-3 left-3 max-w-[60%] rounded-xl bg-white/90 px-2.5 py-1 text-xs font-bold text-tinta-2">Arrastra las fichas o el mapa. Pellizca o usa la rueda para acercar.</p>
      </div>
    </div>
  );
}
