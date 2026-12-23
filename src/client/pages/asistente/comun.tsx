import type { ReactNode } from 'react';
import type { Personaje } from '../../../shared/personaje';

export type Cambiar = (cambio: Partial<Personaje> | ((p: Personaje) => Partial<Personaje>)) => void;

export function Tarjetas({ children }: { children: ReactNode }) {
  return <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{children}</div>;
}

export function TarjetaOpcion({
  elegida,
  onClick,
  titulo,
  children,
  etiqueta,
}: {
  elegida: boolean;
  onClick: () => void;
  titulo: string;
  children?: ReactNode;
  etiqueta?: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={elegida}
      onClick={onClick}
      className={`flex flex-col gap-1 rounded-xl border p-3 text-left transition-colors ${
        elegida ? 'border-amber-400 bg-amber-950/40' : 'border-stone-700 bg-stone-900 hover:border-stone-500'
      }`}
    >
      <span className="flex items-center justify-between gap-2">
        <span className="font-serif text-lg text-amber-100">{titulo}</span>
        {etiqueta}
      </span>
      {children}
    </button>
  );
}

export function Casilla({
  marcada,
  deshabilitada,
  onChange,
  children,
  nota,
}: {
  marcada: boolean;
  deshabilitada?: boolean;
  onChange: (v: boolean) => void;
  children: ReactNode;
  nota?: string;
}) {
  return (
    <label className={`flex cursor-pointer items-start gap-2 rounded-lg px-2 py-1 ${deshabilitada ? 'cursor-not-allowed opacity-50' : 'hover:bg-stone-800'}`}>
      <input type="checkbox" className="mt-1.5 h-4 w-4 accent-amber-400" checked={marcada} disabled={deshabilitada} onChange={(e) => onChange(e.target.checked)} />
      <span>
        {children}
        {nota && <span className="ml-1 text-xs text-stone-400">{nota}</span>}
      </span>
    </label>
  );
}

export function Contador({ actual, total, texto }: { actual: number; total: number; texto: string }) {
  const ok = actual === total;
  return (
    <p className={`text-sm ${ok ? 'text-green-300' : 'text-amber-200'}`} aria-live="polite">
      {texto}: {actual} de {total} {ok ? '✓' : ''}
    </p>
  );
}

export const DIFICULTAD = {
  facil: { texto: 'Fácil', clase: 'bg-green-900 text-green-200' },
  media: { texto: 'Media', clase: 'bg-amber-900 text-amber-200' },
  avanzada: { texto: 'Avanzada', clase: 'bg-red-900 text-red-200' },
};

export const alternar = <T,>(xs: T[], x: T, si: boolean) => (si ? [...xs, x] : xs.filter((y) => y !== x));
