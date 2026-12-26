import { useCallback, useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type PointerEvent, type ReactNode } from 'react';
import { TriangleAlert, X } from 'lucide-react';
import { pocoMovimiento } from './efectos';
import { IconoD20, type Familia, type Icono } from './iconos';

/* ---------- Botones y campos ---------- */

export type Variante = 'primario' | 'secundario' | 'fantasma' | 'ambiente' | 'peligro' | 'familia';

/** Botón de la casa: si tiene canto abajo, se puede tocar. El dorado es siempre la acción principal. */
export function Boton({
  variante = 'primario',
  tam,
  className = '',
  type = 'button',
  ...p
}: ButtonHTMLAttributes<HTMLButtonElement> & { variante?: Variante; tam?: 'chico' | 'grande' }) {
  return <button type={type} {...p} className={`boton boton-${variante} ${tam ? `boton-${tam}` : ''} ${className}`} />;
}

export function Campo({ etiqueta, ayuda, className = '', ...p }: InputHTMLAttributes<HTMLInputElement> & { etiqueta: string; ayuda?: string }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-bold text-tinta-2">{etiqueta}</span>
      <input {...p} className={`campo ${className}`} />
      {ayuda && <span className="mt-1 block text-sm text-tinta-3">{ayuda}</span>}
    </label>
  );
}

/** Encendido y apagado, con su explicación al lado. */
export function Interruptor({ activo, cambiar, children, ayuda, Icono }: { activo: boolean; cambiar: () => void; children: ReactNode; ayuda?: string; Icono?: Icono }) {
  return (
    <button type="button" role="switch" aria-checked={activo} onClick={cambiar} className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-amb-claro">
      {Icono && <Icono className="size-5 text-tinta-3" />}
      <span className="min-w-0 flex-1">
        <span className="block font-bold">{children}</span>
        {ayuda && <span className="block text-sm text-tinta-3">{ayuda}</span>}
      </span>
      <span className="interruptor" aria-hidden />
    </button>
  );
}

/* ---------- Avisos y superficies ---------- */

export function Tarjeta({ titulo, Icono, familia = 'amb', children, className = '' }: { titulo?: string; Icono?: Icono; familia?: Familia; children: ReactNode; className?: string }) {
  return (
    <section className={`carta fam-${familia} p-5 sm:p-6 ${className}`}>
      {titulo && (
        <h2 className="mb-4 flex items-center gap-3">
          {Icono && (
            <span className="insignia size-10 rounded-xl text-lg" aria-hidden>
              <Icono />
            </span>
          )}
          <span className="titulo text-[1.7rem]">{titulo}</span>
        </h2>
      )}
      {children}
    </section>
  );
}

export function Aviso({ familia = 'amb', Icono, children, className = '', papel = 'status' }: { familia?: Familia; Icono?: Icono; children: ReactNode; className?: string; papel?: 'status' | 'alert' | 'note' }) {
  return (
    <div role={papel} className={`aviso fam-${familia} flex items-center gap-2.5 px-3 py-2 text-[0.95rem] ${className}`}>
      {Icono && (
        <span className="insignia size-8" aria-hidden>
          <Icono />
        </span>
      )}
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

export function AvisoError({ texto }: { texto: string | null }) {
  if (!texto) return null;
  return (
    <Aviso familia="rubi" Icono={TriangleAlert} papel="alert" className="anim-subir font-semibold">
      {texto}
    </Aviso>
  );
}

/** Un d20 que gira mientras algo carga. */
export function Cargando({ texto = 'Cargando…' }: { texto?: string }) {
  return (
    <p className="flex flex-col items-center gap-3 py-8 text-center font-bold text-amb-tinta" role="status">
      <IconoD20 className="anim-girar size-12! text-amb-2 [animation-duration:2.4s]" />
      {texto}
    </p>
  );
}

/* ---------- Ventanas ---------- */

/**
 * Ventana de la mesa: en el celular es una hoja que sube desde abajo (se cierra deslizándola);
 * en la computadora, una tarjeta al centro. `children` puede ser una función que recibe `salir`,
 * para cerrar con la misma animación.
 */
export function Ventana({
  titulo,
  Icono,
  familia = 'amb',
  ancho = '38rem',
  cerrar,
  children,
  pie,
  sinMargen = false,
}: {
  titulo: ReactNode;
  Icono?: Icono;
  familia?: Familia;
  ancho?: string;
  cerrar: () => void;
  children: ReactNode | ((salir: () => void) => ReactNode);
  pie?: ReactNode | ((salir: () => void) => ReactNode);
  sinMargen?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const arrastre = useRef<number | null>(null);
  const [baja, setBaja] = useState(0);
  const idTitulo = useId();

  useEffect(() => {
    const d = ref.current;
    if (!d || d.open) return;
    d.showModal();
    // El foco empieza en la ventana, no en la «X»: el lector de pantalla dice el título y no se marca un botón.
    d.focus();
  }, []);

  const salir = useCallback(() => {
    const d = ref.current;
    if (!d) return;
    if (pocoMovimiento()) return d.close();
    d.dataset.sale = '';
    setTimeout(() => d.close(), 180);
  }, []);

  const tomar = (e: PointerEvent) => {
    if (innerWidth >= 640 || (e.target as HTMLElement).closest('button')) return;
    arrastre.current = e.clientY;
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const mover = (e: PointerEvent) => arrastre.current !== null && setBaja(Math.max(0, e.clientY - arrastre.current));
  const soltar = () => {
    if (arrastre.current === null) return;
    arrastre.current = null;
    if (baja > 90) salir();
    setBaja(0);
  };

  const pintar = (x: ReactNode | ((salir: () => void) => ReactNode)) => (typeof x === 'function' ? x(salir) : x);

  return (
    <dialog
      ref={ref}
      tabIndex={-1}
      aria-labelledby={idTitulo}
      className={`ventana fam-${familia}`}
      style={{ ['--ancho' as string]: ancho, ...(baja ? { transform: `translateY(${baja}px)` } : {}) }}
      onClose={cerrar}
      onCancel={(e) => {
        e.preventDefault();
        salir();
      }}
      onClick={(e) => e.target === ref.current && salir()}
    >
      <header onPointerDown={tomar} onPointerMove={mover} onPointerUp={soltar} onPointerCancel={soltar} className="relative flex flex-none touch-none items-center gap-3 border-b border-linea bg-papel px-4 pt-5 pb-3 sm:touch-auto sm:pt-3">
        <span className="absolute top-2 left-1/2 h-1.5 w-11 -translate-x-1/2 rounded-full bg-linea-2 sm:hidden" aria-hidden />
        {Icono && (
          <span className="insignia size-10 rounded-xl text-lg" aria-hidden>
            <Icono />
          </span>
        )}
        <h2 id={idTitulo} className="titulo min-w-0 flex-1 text-2xl">
          {titulo}
        </h2>
        <button type="button" onClick={salir} className="redondo bg-piedra-claro text-tinta-2 hover:bg-amb-claro" aria-label="Cerrar">
          <X />
        </button>
      </header>
      <div className={`min-h-0 flex-1 overflow-y-auto overscroll-contain ${sinMargen ? '' : 'p-4 sm:p-5'}`}>{pintar(children)}</div>
      {pie && <footer className="flex flex-none flex-wrap items-center gap-2 border-t border-linea bg-papel px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">{pintar(pie)}</footer>}
    </dialog>
  );
}
