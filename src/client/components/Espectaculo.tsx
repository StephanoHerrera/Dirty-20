import { useEffect, useMemo, useState } from 'react';
import qrcode from 'qrcode-generator';
import type { EstadoSala, ResultadoTirada } from '../../shared/types';
import { clasePorId } from '../../shared/contenido';
import { pocoMovimiento } from '../efectos';
import { Boton } from '../ui';
import { Retrato } from './Hoja';

/* ---------- Dado que rueda ---------- */

export interface TiradaEnPantalla {
  clave: number;
  autor: string;
  tirada: ResultadoTirada;
}

/**
 * Un d20 que gira y cae en medio de la mesa con el total. Brilla en dorado con un 20 natural
 * y se agrieta con un 1. Se cierra solo o con un toque.
 */
export function DadoAnimado({ t, cerrar }: { t: TiradaEnPantalla; cerrar: () => void }) {
  const [listo, setListo] = useState(pocoMovimiento());
  const r = t.tirada;
  const especial = r.natural20 ? 'veinte' : r.natural1 ? 'uno' : null;

  useEffect(() => {
    const a = setTimeout(() => setListo(true), 750);
    const b = setTimeout(cerrar, 2600);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, [t.clave]);

  const color = especial === 'veinte' ? '#fbbf24' : especial === 'uno' ? '#f87171' : '#e7e5e4';
  return (
    <button
      type="button"
      onClick={cerrar}
      aria-label={`${t.autor} sacó ${r.total}. Toca para cerrar`}
      className="fixed inset-0 z-40 flex flex-col items-center justify-center bg-stone-950/60 backdrop-blur-[2px]"
    >
      <svg viewBox="0 0 100 100" className={`h-44 w-44 drop-shadow-2xl ${listo ? (especial === 'veinte' ? 'anim-brillo-dado' : '') : 'anim-girar'}`} aria-hidden>
        <polygon points="50,3 93,27 93,73 50,97 7,73 7,27" fill="#1c1917" stroke={color} strokeWidth="3" />
        <polygon points="50,20 80,68 20,68" fill="none" stroke={color} strokeWidth="1.5" opacity="0.7" />
        <path d="M50 3 L50 20 M93 27 L80 68 M7 27 L20 68 M93 73 L80 68 M7 73 L20 68 M50 97 L80 68 M50 97 L20 68 M93 27 L50 20 M7 27 L50 20" stroke={color} strokeWidth="1" opacity="0.45" />
        {especial === 'uno' && listo && <path d="M30 18 L42 40 L36 52 L50 66 L46 84" fill="none" stroke="#f87171" strokeWidth="2.5" />}
        <text x="50" y="58" textAnchor="middle" fontSize={listo ? 24 : 18} fontWeight="bold" fill={color} fontFamily="Georgia, serif">
          {listo ? r.total : '?'}
        </text>
      </svg>
      <p className={`mt-2 rounded-lg bg-stone-950/80 px-3 py-1 text-center text-sm text-stone-100 transition-opacity ${listo ? 'opacity-100' : 'opacity-0'}`}>
        <strong>{t.autor}</strong>
        {r.etiqueta ? ` · ${r.etiqueta}` : ` · ${r.formula}`}
        {especial === 'veinte' && <span className="block font-semibold text-amber-300">✨ ¡20 natural!</span>}
        {especial === 'uno' && <span className="block font-semibold text-red-300">💀 1 natural…</span>}
      </p>
    </button>
  );
}

/* ---------- Título de capítulo al cambiar de lugar ---------- */

export function TituloCapitulo({ lugar, objetivo, cerrar }: { lugar: string; objetivo: string; cerrar: () => void }) {
  useEffect(() => {
    const t = setTimeout(cerrar, 3400);
    return () => clearTimeout(t);
  }, [lugar]);
  return (
    <div className="pointer-events-none fixed inset-x-0 top-1/4 z-30 flex justify-center px-4" role="status">
      <div className="anim-capitulo rounded-xl border border-amber-500/60 bg-stone-950/95 px-8 py-5 text-center shadow-2xl backdrop-blur-sm">
        <p className="text-xs tracking-[0.3em] text-amber-400/80 uppercase">Nuevo lugar</p>
        <p className="font-serif text-3xl text-amber-100 sm:text-4xl">📍 {lugar}</p>
        {objetivo && <p className="mt-1 text-sm text-stone-300">🎯 {objetivo}</p>}
      </div>
    </div>
  );
}

/* ---------- Código QR ---------- */

export function CodigoQR({ texto, tam = 148 }: { texto: string; tam?: number }) {
  const celdas = useMemo(() => {
    const qr = qrcode(0, 'M');
    qr.addData(texto);
    qr.make();
    const n = qr.getModuleCount();
    const xs: [number, number][] = [];
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) xs.push([x, y]);
    return { n, xs };
  }, [texto]);
  const m = 2; // margen blanco
  return (
    <svg viewBox={`0 0 ${celdas.n + m * 2} ${celdas.n + m * 2}`} width={tam} height={tam} role="img" aria-label="Código QR del enlace de invitación" shapeRendering="crispEdges">
      <rect width="100%" height="100%" fill="#fff" />
      {celdas.xs.map(([x, y]) => (
        <rect key={`${x}-${y}`} x={x + m} y={y + m} width="1" height="1" fill="#0c0a09" />
      ))}
    </svg>
  );
}

/* ---------- Sala de espera ---------- */

/**
 * Antes de empezar: quién llegó, con qué personaje y si ya está listo. El anfitrión ve el código QR
 * para que quien esté al lado entre escaneándolo.
 */
export function SalaEspera({ estado, enlace, marcarListo }: { estado: EstadoSala; enlace: string | null; marcarListo: (v: boolean) => void }) {
  const [verQR, setVerQR] = useState(false);
  const yo = estado.jugadores.find((j) => j.id === estado.yo);
  const presentes = estado.jugadores.filter((j) => j.conectado && !j.ausente);
  const listos = presentes.filter((j) => j.listo).length;
  return (
    <section className="m-3 rounded-xl border border-amber-700/60 bg-amber-950/20 p-3" aria-label="Sala de espera">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="flex-1 font-serif text-lg text-amber-200">
          🏕️ Sala de espera <span className="text-sm text-stone-300">· {listos} de {presentes.length} listos</span>
        </h2>
        {yo && (
          <Boton variante={yo.listo ? 'secundario' : 'primario'} className="py-1 text-sm" onClick={() => marcarListo(!yo.listo)}>
            {yo.listo ? '↩️ Ya no estoy listo' : '✅ Estoy listo'}
          </Boton>
        )}
      </div>
      <ul className="mt-2 grid gap-1.5 sm:grid-cols-2">
        {estado.jugadores.map((j) => {
          const pj = estado.personajes.find((p) => p.jugadorId === j.id)?.personaje;
          return (
            <li key={j.id} className={`flex items-center gap-2 rounded-lg bg-stone-900/70 px-2 py-1.5 ${j.conectado ? '' : 'opacity-50'}`}>
              <Retrato nombre={pj?.nombre ?? j.nombre} color={j.color} tam="sm" imagen={pj?.identidad.imagen} />
              <div className="min-w-0 flex-1 text-sm">
                <p className="truncate font-semibold" style={{ color: j.color }}>
                  {j.nombre}
                  {j.id === estado.yo ? ' (tú)' : ''}
                </p>
                <p className="truncate text-xs text-stone-400">{pj ? `${pj.nombre} · ${clasePorId.get(pj.clase)?.nombre ?? ''}` : 'Sin personaje todavía'}</p>
              </div>
              <span className="flex-none text-sm" title={j.listo ? 'Listo' : j.conectado ? 'Preparándose' : 'Desconectado'}>
                {j.listo ? '✅' : j.conectado ? '⏳' : '💤'}
              </span>
            </li>
          );
        })}
      </ul>
      {enlace && (
        <div className="mt-2">
          <button className="text-sm text-amber-300 underline" onClick={() => setVerQR((x) => !x)} aria-expanded={verQR}>
            📱 {verQR ? 'Ocultar código QR' : 'Mostrar código QR para invitar'}
          </button>
          {verQR && (
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <CodigoQR texto={enlace} />
              <p className="max-w-56 text-sm text-stone-300">Quien esté contigo lo escanea con la cámara del celular y entra directo a tu mesa.</p>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
