import type { ReactNode } from 'react';
import { Check } from 'lucide-react';
import type { Personaje } from '../../../shared/personaje';
import type { Familia, Icono } from '../../iconos';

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
  Icono,
  familia = 'amb',
}: {
  elegida: boolean;
  onClick: () => void;
  titulo: string;
  children?: ReactNode;
  etiqueta?: ReactNode;
  Icono?: Icono;
  familia?: Familia;
}) {
  return (
    <button type="button" aria-pressed={elegida} onClick={onClick} className={`carta-tocable fam-${familia} relative flex items-start gap-3 p-3.5`}>
      {Icono && (
        <span className="insignia size-11 rounded-xl text-xl" aria-hidden>
          <Icono />
        </span>
      )}
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex items-center justify-between gap-2">
          <span className="titulo text-xl">{titulo}</span>
          {etiqueta}
        </span>
        {children}
      </span>
      {elegida && (
        <span className="anim-brotar absolute -top-2 -right-2 flex size-7 items-center justify-center rounded-full border-2 border-white bg-amb text-white" aria-hidden>
          <Check className="size-4! stroke-[4]" />
        </span>
      )}
    </button>
  );
}

/** Un subtítulo dentro de un paso, con su icono de color. */
export function Subtitulo({ Icono, familia, children }: { Icono: Icono; familia: Familia; children: ReactNode }) {
  return (
    <h3 className={`fam-${familia} flex items-center gap-2.5`} style={{ color: 'var(--f-tinta)' }}>
      <span className="insignia" aria-hidden>
        <Icono />
      </span>
      <span className="titulo lanza flex-1 text-[1.45rem]">{children}</span>
    </h3>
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
    <label className={`flex items-start gap-2.5 rounded-xl px-2.5 py-2 ${marcada ? 'bg-amb-claro' : ''} ${deshabilitada ? 'cursor-not-allowed opacity-55' : 'cursor-pointer hover:bg-amb-claro'}`}>
      <input type="checkbox" className="mt-0.5 size-5 flex-none" checked={marcada} disabled={deshabilitada} onChange={(e) => onChange(e.target.checked)} />
      <span className="min-w-0">
        {children}
        {nota && <span className="ml-1 text-xs font-bold text-tinta-3">{nota}</span>}
      </span>
    </label>
  );
}

export function Contador({ actual, total, texto }: { actual: number; total: number; texto: string }) {
  const ok = actual === total;
  return (
    <p className={`pastilla px-3 py-1 text-sm ${ok ? 'fam-bosque' : 'fam-oro'}`} aria-live="polite">
      {texto}: {actual} de {total} {ok && <Check className="size-4! stroke-[4]" />}
    </p>
  );
}

export const DIFICULTAD: Record<'facil' | 'media' | 'avanzada', { texto: string; familia: Familia }> = {
  facil: { texto: 'Fácil', familia: 'bosque' },
  media: { texto: 'Media', familia: 'oro' },
  avanzada: { texto: 'Avanzada', familia: 'rubi' },
};

export const alternar = <T,>(xs: T[], x: T, si: boolean) => (si ? [...xs, x] : xs.filter((y) => y !== x));
