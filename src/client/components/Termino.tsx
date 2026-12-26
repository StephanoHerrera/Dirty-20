import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { glosarioPorId } from '../../shared/contenido';

// En el servidor (pruebas) no hay pantalla que medir.
const alPintar = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/** Palabra técnica con una explicación sencilla al tocarla. */
export function Termino({ id, children }: { id: string; children?: ReactNode }) {
  const entrada = glosarioPorId.get(id);
  const [abierto, setAbierto] = useState(false);
  const boton = useRef<HTMLButtonElement>(null);
  const globo = useRef<HTMLSpanElement>(null);
  const idAyuda = useId();

  // La explicación va en la capa de arriba del navegador: nunca la recorta el panel donde está la palabra.
  alPintar(() => {
    const g = globo.current;
    const b = boton.current;
    if (!abierto || !g || !b) return;
    g.showPopover?.();
    const r = b.getBoundingClientRect();
    const ancho = Math.min(288, innerWidth - 24);
    g.style.width = `${ancho}px`;
    g.style.left = `${Math.min(innerWidth - ancho - 12, Math.max(12, r.left + r.width / 2 - ancho / 2))}px`;
    const alto = g.offsetHeight;
    g.style.top = `${r.bottom + alto + 16 < innerHeight ? r.bottom + 8 : Math.max(8, r.top - alto - 8)}px`;
  }, [abierto]);

  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: PointerEvent) => {
      if (!boton.current?.contains(e.target as Node) && !globo.current?.contains(e.target as Node)) setAbierto(false);
    };
    const cerrar = () => setAbierto(false);
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      setAbierto(false);
    };
    document.addEventListener('pointerdown', fuera);
    document.addEventListener('keydown', esc, true);
    document.addEventListener('scroll', cerrar, true);
    return () => {
      document.removeEventListener('pointerdown', fuera);
      document.removeEventListener('keydown', esc, true);
      document.removeEventListener('scroll', cerrar, true);
    };
  }, [abierto]);

  if (!entrada) return <>{children}</>;
  return (
    <span className="inline-block">
      <button
        ref={boton}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setAbierto(!abierto);
        }}
        aria-expanded={abierto}
        aria-describedby={abierto ? idAyuda : undefined}
        className="cursor-help font-[inherit] underline decoration-[color-mix(in_oklab,currentColor_45%,transparent)] decoration-dotted decoration-2 underline-offset-[3px]"
      >
        {children ?? entrada.termino}
      </button>
      {abierto && (
        <span
          ref={globo}
          id={idAyuda}
          role="tooltip"
          popover="manual"
          className="anim-brotar fixed inset-auto z-50 m-0 rounded-2xl border-2 border-amb-2 bg-white p-3.5 text-left font-sans text-[0.92rem] leading-snug font-medium text-tinta normal-case shadow-[0_16px_40px_-12px_rgb(44_37_54/0.55)]"
        >
          <strong className="titulo mb-1 block text-xl text-amb-tinta">{entrada.termino}</strong>
          {entrada.texto}
        </span>
      )}
    </span>
  );
}
