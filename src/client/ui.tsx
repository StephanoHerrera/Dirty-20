import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from 'react';

export function Boton({
  variante = 'primario',
  className = '',
  ...p
}: ButtonHTMLAttributes<HTMLButtonElement> & { variante?: 'primario' | 'secundario' | 'fantasma' }) {
  const estilos = {
    primario: 'bg-amber-400 text-stone-950 hover:bg-amber-300 font-semibold',
    secundario: 'bg-stone-800 text-stone-100 hover:bg-stone-700 border border-stone-600',
    fantasma: 'text-stone-300 hover:text-stone-100 hover:bg-stone-800',
  }[variante];
  return (
    <button
      {...p}
      className={`rounded-lg px-4 py-2 transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${estilos} ${className}`}
    />
  );
}

export function Campo({ etiqueta, ayuda, ...p }: InputHTMLAttributes<HTMLInputElement> & { etiqueta: string; ayuda?: string }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium text-stone-300">{etiqueta}</span>
      <input
        {...p}
        className="w-full rounded-lg border border-stone-600 bg-stone-900 px-3 py-2 text-stone-100 placeholder:text-stone-500"
      />
      {ayuda && <span className="mt-1 block text-sm text-stone-400">{ayuda}</span>}
    </label>
  );
}

export function Tarjeta({ titulo, children }: { titulo?: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-stone-700 bg-stone-900/80 p-6 shadow-xl">
      {titulo && <h2 className="mb-4 font-serif text-2xl text-amber-200">{titulo}</h2>}
      {children}
    </section>
  );
}

export function AvisoError({ texto }: { texto: string | null }) {
  if (!texto) return null;
  return (
    <p role="alert" className="rounded-lg border border-red-800 bg-red-950/60 px-3 py-2 text-red-200">
      {texto}
    </p>
  );
}

export function Pantalla({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-full max-w-lg flex-col justify-center gap-6 px-4 py-10">
      <h1 className="text-center font-serif text-4xl text-amber-300">🎲 Mesa del DM</h1>
      {children}
      <footer className="text-center text-sm text-stone-500">
        <a href="/creditos" onClick={(e) => { e.preventDefault(); history.pushState(null, '', '/creditos'); dispatchEvent(new PopStateEvent('popstate')); }} className="underline hover:text-stone-300">
          Créditos y licencia del SRD 5.1
        </a>
      </footer>
    </main>
  );
}
