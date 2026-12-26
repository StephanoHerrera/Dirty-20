import { useEffect, useRef, useState } from 'react';
import { Check, Minus, Plus, X } from 'lucide-react';
import { CARAS, type Caras, type PeticionTirada } from '../../shared/schemas';
import { conSigno } from '../../shared/personaje';
import type { ResultadoTirada } from '../../shared/types';
import { nombreCorto } from '../actores';
import { COLOR_DADO, dadoEnEspera, lanzarDados, type DadoLanzado } from '../dados3d';
import { pocoMovimiento } from '../efectos';
import type { Respuesta } from '../useSala';

/* ---------- Dado plano: para botones y para el chat ---------- */

/** Silueta y facetas de cada dado: se reconocen por forma y por color. */
const FORMAS: Record<number, { borde: string; luz: string; lineas: string; y: number }> = {
  4: { borde: 'M50 8 94 84H6z', luz: 'M50 8 94 84 50 62z', lineas: 'M50 8v54M50 62 94 84M50 62 6 84', y: 62 },
  6: { borde: 'M50 5 90 26v48L50 95 10 74V26z', luz: 'M50 5 90 26 50 47 10 26z', lineas: 'M10 26 50 47 90 26M50 47v48', y: 57 },
  8: { borde: 'M50 4 92 50 50 96 8 50z', luz: 'M50 4 92 50 50 62z', lineas: 'M8 50 50 62 92 50M50 4v58M50 62v34', y: 44 },
  10: { borde: 'M50 4 95 44v14L50 96 5 58V44z', luz: 'M50 4 95 44 72 60z', lineas: 'M50 4 28 60 50 72 72 60zM5 44l23 16M95 44 72 60M50 72v24', y: 46 },
  12: { borde: 'M50 4 79 13 96 37v28L79 88l-29 8-29-8L4 65V37l17-24z', luz: 'M50 4 79 13 96 37 76 42 50 24z', lineas: 'M50 24 76 42 66 73H34L24 42zM50 4v20M96 37l-20 5M79 88 66 73M21 88l13-15M4 37l20 5', y: 52 },
  20: { borde: 'M50 4 90 27v46L50 96 10 73V27z', luz: 'M50 4 90 27 50 27z', lineas: 'M50 26 74 67H26zM50 4v22M90 27 74 67M10 27l16 40M90 73l-16-6M10 73l16-6M50 96l24-29M50 96 26 67M50 26l40 1M50 26l-40 1', y: 56 },
  100: { borde: 'M50 4 95 44v14L50 96 5 58V44z', luz: 'M50 4 95 44 72 60z', lineas: 'M50 4 28 60 50 72 72 60zM5 44l23 16M95 44 72 60M50 72v24', y: 46 },
};

export function DadoPlano({ caras, valor, color, tam = 48, apagado, className = '' }: { caras: number; valor?: string | number; color?: string; tam?: number; apagado?: boolean; className?: string }) {
  const f = FORMAS[caras] ?? FORMAS[20];
  const t = String(valor ?? '');
  return (
    <svg viewBox="0 0 100 100" width={tam} height={tam} className={`flex-none drop-shadow-[0_2px_2px_rgb(44_37_54/0.3)] ${apagado ? 'opacity-45 grayscale' : ''} ${className}`} aria-hidden>
      <path d={f.borde} fill={color ?? COLOR_DADO[caras] ?? COLOR_DADO[20]} />
      <path d={f.luz} fill="#fff" fillOpacity=".26" />
      <path d={f.lineas} fill="none" stroke="#fff" strokeOpacity=".36" strokeWidth="2.200" />
      <path d={f.borde} fill="none" stroke="#fff" strokeOpacity=".7" strokeWidth="3" strokeLinejoin="round" />
      <text x="50" y={f.y} dy="0.34em" textAnchor="middle" fill="#fff" fontFamily="var(--font-titulo)" fontWeight="800" fontSize={t.length > 2 ? 30 : t.length > 1 ? 38 : 44} style={{ paintOrder: 'stroke', stroke: 'rgb(44 37 54 / .35)', strokeWidth: 4 }}>
        {t}
      </text>
    </svg>
  );
}

/* ---------- Dado que espera su tirada ---------- */

export function DadoEnEspera({ caras = 20, color, tam = 92, girando }: { caras?: number; color?: string; tam?: number; girando?: boolean }) {
  const lienzo = useRef<HTMLCanvasElement>(null);
  const control = useRef<ReturnType<typeof dadoEnEspera> | null>(null);
  useEffect(() => {
    if (!lienzo.current) return;
    control.current = dadoEnEspera(lienzo.current, caras, { color, quieto: pocoMovimiento() });
    return () => control.current?.parar();
  }, [caras, color]);
  useEffect(() => {
    if (girando) control.current?.prisa();
  }, [girando]);
  return <canvas ref={lienzo} style={{ width: tam, height: tam }} className="flex-none drop-shadow-[0_6px_8px_rgb(44_37_54/0.35)]" aria-hidden />;
}

/* ---------- Tirada en pantalla ---------- */

export interface TiradaEnPantalla {
  clave: number;
  autor: string;
  tirada: ResultadoTirada;
  /** «vs CA» en el texto: es un ataque. */
  ataque?: boolean;
}

/**
 * Los dados ruedan en medio de la mesa y se detienen en su resultado. Con ventaja o desventaja caen
 * los dos y el que no cuenta se apaga. No estorba: se puede seguir tocando lo de abajo.
 */
export function DadoAnimado({ t, cerrar, alCaer }: { t: TiradaEnPantalla; cerrar: () => void; alCaer?: () => void }) {
  const lienzo = useRef<HTMLCanvasElement>(null);
  const [listo, setListo] = useState(pocoMovimiento());
  const r = t.tirada;
  const especial = r.natural20 ? 'veinte' : r.natural1 ? 'uno' : null;
  const dados: DadoLanzado[] = [...r.dados.map((valor) => ({ caras: r.caras, valor })), ...r.descartados.map((valor) => ({ caras: r.caras, valor, descartado: true }))].slice(0, 6);

  useEffect(() => {
    if (!lienzo.current) return;
    setListo(pocoMovimiento());
    const parar = lanzarDados(lienzo.current, dados, {
      especial,
      quieto: pocoMovimiento(),
      alCaer: () => {
        setListo(true);
        alCaer?.();
      },
    });
    const fin = setTimeout(cerrar, especial ? 3100 : 2500);
    return () => {
      parar();
      clearTimeout(fin);
    };
  }, [t.clave]);

  const cuenta = r.modificador || r.dados.length > 1 ? `${r.dados.join(' + ')}${r.modificador ? ` ${r.modificador < 0 ? '−' : '+'} ${Math.abs(r.modificador)}` : ''}` : '';
  const resultado = r.exito === undefined ? null : r.exito ? (t.ataque ? (r.natural20 ? '¡Crítico!' : '¡Impacta!') : '¡Lo logra!') : t.ataque ? 'Falla' : 'No lo logra';
  return (
    <div
      role="status"
      aria-label={`${t.autor} sacó ${r.total}`}
      className="anim-aparecer pointer-events-none fixed inset-0 z-40 flex flex-col items-center justify-center bg-[radial-gradient(ellipse_70%_44%_at_50%_40%,rgb(255_255_255/0.92),rgb(255_255_255/0.5)_65%,rgb(255_255_255/0.2))] pb-[16vh]"
    >
      <canvas ref={lienzo} className="h-64 w-[min(96vw,38rem)] sm:h-80" aria-hidden />
      <div className={`carta -mt-6 flex min-w-52 flex-col items-center gap-1 border-[3px]! px-6 pt-3 pb-4 text-center shadow-[0_18px_44px_-16px_rgb(44_37_54/0.6)]! ${especial === 'veinte' ? 'border-oro!' : especial === 'uno' || r.exito === false ? 'border-rubi!' : r.exito ? 'border-bosque!' : 'border-violeta!'} ${listo ? 'anim-brotar' : 'invisible'}`}>
        <p className="font-extrabold text-tinta-2">
          {nombreCorto(t.autor)} · {r.etiqueta || r.formula}
        </p>
        <p className="titulo flex items-baseline gap-2 text-6xl font-extrabold">
          <span className={especial === 'veinte' ? 'text-[#b67c0c]' : especial === 'uno' ? 'text-rubi' : 'text-violeta-tinta'}>{r.total}</span>
          {cuenta && <span className="font-sans text-lg font-bold text-tinta-3">{cuenta}</span>}
        </p>
        {especial ? (
          <p className={`liston py-1.5 text-xl font-extrabold ${especial === 'veinte' ? 'bg-oro text-oro-tinta' : 'bg-rubi text-white'}`}>{especial === 'veinte' ? '¡20 natural!' : '1 natural…'}</p>
        ) : (
          resultado && (
            <p className={`liston flex items-center gap-2 py-1.5 text-xl font-extrabold text-white ${r.exito ? 'bg-bosque' : 'bg-rubi'}`}>
              {r.exito ? <Check className="stroke-[3.5]" /> : <X className="stroke-[3.5]" />} {resultado}
            </p>
          )
        )}
      </div>
    </div>
  );
}

/* ---------- Bandeja de dados ---------- */

function Paso({ etiqueta, valor, cambiar, min, max }: { etiqueta: string; valor: string; cambiar: (d: number) => void; min: boolean; max: boolean }) {
  return (
    <div className="flex items-center gap-1" role="group" aria-label={etiqueta}>
      <span className="mr-0.5 text-sm font-bold text-tinta-2">{etiqueta}</span>
      <button type="button" onClick={() => cambiar(-1)} disabled={min} className="redondo size-9 bg-violeta-claro text-violeta-tinta disabled:opacity-40" aria-label={`Menos ${etiqueta.toLowerCase()}`}>
        <Minus />
      </button>
      <span className="w-8 text-center text-lg font-extrabold tabular-nums" aria-live="polite">
        {valor}
      </span>
      <button type="button" onClick={() => cambiar(1)} disabled={max} className="redondo size-9 bg-violeta-claro text-violeta-tinta disabled:opacity-40" aria-label={`Más ${etiqueta.toLowerCase()}`}>
        <Plus />
      </button>
    </div>
  );
}

/** Todos los dados a la mano: un toque y ruedan. Cuántos, con qué bono y con ventaja, opcional. */
export function BandejaDados({ tirar }: { tirar: (p: PeticionTirada) => Promise<Respuesta> }) {
  const [cantidad, setCantidad] = useState(1);
  const [bono, setBono] = useState(0);
  const [modo, setModo] = useState<PeticionTirada['modo']>('normal');
  const [error, setError] = useState<string | null>(null);
  const lanzar = async (caras: Caras) => {
    const r = await tirar({ caras, cantidad, modificador: bono, modo: caras === 20 && cantidad === 1 ? modo : 'normal' });
    setError(r.ok ? null : r.error);
  };
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-7 gap-1">
        {CARAS.map((c) => (
          <button key={c} type="button" onClick={() => void lanzar(c)} className="group flex flex-col items-center gap-0.5 rounded-2xl py-1.5 transition-transform hover:bg-violeta-claro active:scale-90" aria-label={`Tirar un d${c}`} title={`Tirar ${cantidad}d${c}${bono ? conSigno(bono) : ''}`}>
            <DadoPlano caras={c} valor={c === 100 ? '%' : c} tam={42} className="transition-transform duration-200 group-hover:rotate-12" />
            <span className="text-xs font-extrabold text-tinta-2">d{c}</span>
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <Paso etiqueta="Dados" valor={String(cantidad)} cambiar={(d) => setCantidad((x) => Math.min(20, Math.max(1, x + d)))} min={cantidad <= 1} max={cantidad >= 20} />
        <Paso etiqueta="Bono" valor={bono ? conSigno(bono) : '0'} cambiar={(d) => setBono((x) => Math.min(30, Math.max(-30, x + d)))} min={bono <= -30} max={bono >= 30} />
        <div className="flex gap-1" role="radiogroup" aria-label="Ventaja o desventaja (solo un d20)">
          {(['ventaja', 'desventaja'] as const).map((m) => (
            <button key={m} type="button" role="radio" aria-checked={modo === m && cantidad === 1} disabled={cantidad !== 1} onClick={() => setModo(modo === m ? 'normal' : m)} className={`pastilla min-h-9 border-2 px-3 disabled:opacity-40 ${modo === m && cantidad === 1 ? 'border-violeta bg-violeta text-white' : 'border-linea-2 bg-white text-tinta-2'}`} title="Tira dos d20 y cuenta uno">
              {m === 'ventaja' ? 'Ventaja' : 'Desventaja'}
            </button>
          ))}
        </div>
      </div>
      {error && (
        <p role="alert" className="text-sm font-bold text-rubi">
          {error}
        </p>
      )}
      <p className="text-xs text-tinta-3">Son tiros libres, para divertirse o decidir algo entre ustedes. Las tiradas de la historia las pide el DM.</p>
    </div>
  );
}
