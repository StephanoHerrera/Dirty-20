import { useEffect, useMemo, type ReactNode } from 'react';
import { ambienteDe, pintarAmbiente } from '../ambiente';
import { navegar } from '../api';
import { DadoEnEspera } from './Dados';
import { Paisaje } from './Paisaje';

/** El nombre del juego con su dado, que gira despacio. */
export function Logo({ chico }: { chico?: boolean }) {
  return (
    <div className="flex items-center justify-center gap-3 text-white [text-shadow:0_2px_0_var(--amb-hondo),0_4px_22px_var(--amb-hondo)]">
      <DadoEnEspera color="#e39a1c" tam={chico ? 60 : 88} />
      <h1 className={`titulo font-extrabold ${chico ? 'text-5xl' : 'text-6xl sm:text-7xl'}`}>Dirty 20</h1>
    </div>
  );
}

/** Fondo de las pantallas de entrada: un paisaje arriba que se funde con la página. */
export function Escenografia({ lugar, alto }: { lugar: string; alto: string }) {
  const ambiente = useMemo(() => ambienteDe({ escena: { lugar, objetivo: '' }, combate: null }), [lugar]);
  useEffect(() => {
    pintarAmbiente(ambiente.paleta);
    return () => pintarAmbiente(null);
  }, [ambiente]);
  return (
    <div className="absolute inset-x-0 top-0 overflow-hidden" style={{ height: alto }}>
      {/* El paisaje termina un poco antes que la caja, detrás de la ola, para que no asome una línea por redondeo. */}
      <div className="absolute inset-x-0 top-0 bottom-1">
        <Paisaje ambiente={ambiente} />
      </div>
      <div className="absolute inset-x-0 top-0 h-2/3 bg-[linear-gradient(180deg,color-mix(in_oklab,var(--amb)_62%,transparent),transparent)]" />
      <svg viewBox="0 0 1200 60" preserveAspectRatio="none" className="absolute inset-x-0 -bottom-px h-8 w-full sm:h-12" aria-hidden>
        <path d="M0 60V34c180-34 380-34 600-10s420 24 600-10v46z" fill="var(--fondo)" />
      </svg>
    </div>
  );
}

/** Marco de las pantallas de entrada: el paisaje, el logo y las tarjetas encima. */
export function Pantalla({ children, lugar = 'La torre', ancha }: { children: ReactNode; lugar?: string; ancha?: boolean }) {
  return (
    <div className="relative min-h-full">
      <Escenografia lugar={lugar} alto="clamp(330px, 54vh, 540px)" />
      <main className={`relative mx-auto flex min-h-full flex-col gap-5 px-4 pb-8 ${ancha ? 'max-w-5xl' : 'max-w-lg'}`}>
        <header className="pt-[clamp(1.25rem,6vh,4rem)] pb-[clamp(0.75rem,5vh,3.5rem)] text-center">
          <Logo />
          <p className="mx-auto mt-1 max-w-md text-lg leading-snug font-extrabold text-balance text-white [text-shadow:0_1px_0_var(--amb-hondo),0_2px_12px_var(--amb-hondo)]">Aventuras de rol con amigos, cada quien desde su casa</p>
        </header>
        {children}
        <footer className="mt-auto pt-4 text-center text-sm">
          <a
            href="/creditos"
            onClick={(e) => {
              e.preventDefault();
              navegar('/creditos');
            }}
            className="font-bold text-tinta-3 underline underline-offset-2 hover:text-tinta"
          >
            Créditos y licencia del SRD 5.1
          </a>
        </footer>
      </main>
    </div>
  );
}
