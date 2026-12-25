import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { glosarioPorId } from '../../shared/contenido';

/** Palabra técnica con una explicación sencilla al tocarla. */
export function Termino({ id, children }: { id: string; children?: ReactNode }) {
  const entrada = glosarioPorId.get(id);
  const [abierto, setAbierto] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  const idAyuda = useId();

  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setAbierto(false);
    };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setAbierto(false);
    document.addEventListener('pointerdown', fuera);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', fuera);
      document.removeEventListener('keydown', esc);
    };
  }, [abierto]);

  if (!entrada) return <>{children}</>;
  return (
    <span ref={ref} className="relative inline-block">
      <button
        type="button"
        onClick={() => setAbierto(!abierto)}
        aria-expanded={abierto}
        aria-describedby={abierto ? idAyuda : undefined}
        className="cursor-help underline decoration-amber-400/70 decoration-dotted underline-offset-4"
      >
        {children ?? entrada.termino}
      </button>
      {abierto && (
        <span
          id={idAyuda}
          role="tooltip"
          className="absolute top-full left-1/2 z-50 mt-1 block w-64 -translate-x-1/2 rounded-xl border border-amber-700 bg-stone-900 p-3 text-left text-sm font-normal text-stone-100 shadow-2xl"
        >
          <strong className="mb-1 block text-amber-200">{entrada.termino}</strong>
          {entrada.texto}
        </span>
      )}
    </span>
  );
}
