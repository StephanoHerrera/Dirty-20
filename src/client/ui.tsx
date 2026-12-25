import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from 'react';

export function Boton({
  variante = 'primario',
  className = '',
  ...p
}: ButtonHTMLAttributes<HTMLButtonElement> & { variante?: 'primario' | 'secundario' | 'fantasma' }) {
  const estilos = {
    // Primario: dorado miel con un poco de relieve, para que se note qué es lo importante.
    primario:
      'bg-gradient-to-b from-amber-300 to-amber-500 text-stone-950 font-bold shadow-[0_1px_0_rgb(255_255_255/0.35)_inset,0_6px_16px_-6px_rgb(227_151_39/0.6)] hover:from-amber-200 hover:to-amber-400 disabled:from-stone-700 disabled:to-stone-700 disabled:text-stone-300',
    secundario: 'bg-stone-800/90 text-stone-100 hover:bg-stone-700 border border-stone-600/80 shadow-[0_1px_0_rgb(255_240_220/0.05)_inset] font-semibold',
    fantasma: 'text-stone-300 hover:text-stone-50 hover:bg-stone-800/80 font-semibold',
  }[variante];
  return (
    <button
      {...p}
      className={`rounded-xl px-4 py-2 disabled:cursor-not-allowed disabled:opacity-60 disabled:shadow-none ${estilos} ${className}`}
    />
  );
}

export function Campo({ etiqueta, ayuda, ...p }: InputHTMLAttributes<HTMLInputElement> & { etiqueta: string; ayuda?: string }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-semibold text-stone-200">{etiqueta}</span>
      <input
        {...p}
        className="w-full rounded-xl border border-stone-600 bg-stone-950/60 px-3 py-2.5 text-stone-50 shadow-[0_2px_6px_rgb(0_0_0/0.25)_inset] placeholder:text-stone-500 focus:border-amber-400"
      />
      {ayuda && <span className="mt-1 block text-sm text-stone-400">{ayuda}</span>}
    </label>
  );
}

export function Tarjeta({ titulo, children }: { titulo?: string; children: ReactNode }) {
  return (
    <section className="superficie rounded-3xl p-5 sm:p-6">
      {titulo && <h2 className="mb-4 font-serif text-2xl font-semibold text-amber-200">{titulo}</h2>}
      {children}
    </section>
  );
}

export function AvisoError({ texto }: { texto: string | null }) {
  if (!texto) return null;
  return (
    <p role="alert" className="rounded-xl border border-red-800/80 bg-red-950/50 px-3 py-2 text-red-100">
      {texto}
    </p>
  );
}

export function Pantalla({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-full max-w-lg flex-col justify-center gap-6 px-4 py-10">
      <header className="text-center">
        <h1 className="font-serif text-5xl font-bold text-amber-300 drop-shadow-[0_2px_12px_rgb(243_176_62/0.25)]">🎲 Dirty 20</h1>
        <p className="mt-1 text-stone-300">Aventuras de rol con amigos, cada quien desde su casa</p>
      </header>
      {children}
      <footer className="text-center text-sm text-stone-400">
        <a href="/creditos" onClick={(e) => { e.preventDefault(); history.pushState(null, '', '/creditos'); dispatchEvent(new PopStateEvent('popstate')); }} className="underline hover:text-stone-300">
          Créditos y licencia del SRD 5.1
        </a>
      </footer>
    </main>
  );
}
