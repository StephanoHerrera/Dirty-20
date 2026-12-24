import { useEffect, useRef } from 'react';
import type { JugadorPublico, Mensaje } from '../../shared/types';

/** Quita el bloque de sugerencias del texto que llega en streaming. */
const sinSugerencias = (t: string) => t.split(/\n?\s*\**SUGERENCIAS/i)[0];

export function Chat({
  mensajes,
  jugadores,
  nuevosDesde,
  parcial,
}: {
  mensajes: Mensaje[];
  jugadores: JugadorPublico[];
  nuevosDesde: number;
  parcial: string | null;
}) {
  const fin = useRef<HTMLDivElement>(null);
  const colores = new Map(jugadores.map((j) => [j.id, j.color]));

  useEffect(() => {
    fin.current?.scrollIntoView({ block: 'end' });
  }, [mensajes.length, parcial]);

  return (
    <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4 break-words" role="log" aria-live="polite" aria-label="Narración y chat">
      {mensajes.length === 0 && <p className="text-center text-stone-400">Aún no pasa nada.</p>}
      {mensajes.map((m) => (
        <Burbuja key={m.id} m={m} color={m.autorId ? colores.get(m.autorId) : undefined} nuevo={m.id > nuevosDesde} />
      ))}
      {parcial !== null && (
        <div className="max-w-prose rounded-r-xl border-l-4 border-amber-500 bg-stone-900/80 px-4 py-3" aria-busy="true">
          <span className="text-sm font-semibold text-amber-300">DM</span>
          <p className="whitespace-pre-wrap font-serif text-lg leading-relaxed text-stone-100">
            {sinSugerencias(parcial) || '…'}
            <span className="ml-1 inline-block animate-pulse motion-reduce:animate-none">▍</span>
          </p>
        </div>
      )}
      <div ref={fin} />
    </div>
  );
}

function Burbuja({ m, color, nuevo }: { m: Mensaje; color?: string; nuevo: boolean }) {
  if (m.tipo === 'narracion')
    return (
      <div className="max-w-prose rounded-r-xl border-l-4 border-amber-500 bg-stone-900/80 px-4 py-3">
        <span className="text-sm font-semibold text-amber-300">DM</span>
        <p className="whitespace-pre-wrap font-serif text-lg leading-relaxed text-stone-100">{m.texto}</p>
      </div>
    );

  if (m.tipo === 'sistema') return <p className="text-center text-sm text-stone-400">{m.texto}</p>;

  if (m.tipo === 'tirada' && m.tirada) {
    const t = m.tirada;
    const especial = t.natural20 ? 'veinte' : t.natural1 ? 'uno' : null;
    return (
      <div
        className={`mx-auto max-w-md rounded-xl border p-3 text-center ${
          especial === 'veinte' ? 'border-amber-400 bg-amber-950/50' : especial === 'uno' ? 'border-red-700 bg-red-950/50' : 'border-stone-700 bg-stone-900'
        } ${nuevo ? 'anim-rodar' : ''} ${nuevo && especial === 'veinte' ? 'anim-brillo' : ''}`}
      >
        <div className="flex items-center justify-between gap-2 text-sm">
          <span className="font-semibold" style={{ color: color ?? '#fca5a5' }}>
            {m.autor}
          </span>
          <span className={`rounded px-1.5 text-xs ${t.pedidaPorDm ? 'bg-amber-400 text-stone-950' : 'bg-stone-700 text-stone-300'}`}>
            {t.pedidaPorDm ? 'pedida por el DM' : 'tiro libre'}
          </span>
        </div>
        {t.etiqueta && <div className="text-sm text-stone-300">{t.etiqueta}</div>}
        <div className={`font-serif text-4xl font-bold ${especial === 'uno' && nuevo ? 'anim-temblor' : ''}`}>{t.total}</div>
        <div className="text-stone-300 tabular-nums">
          {t.texto}
          {t.cd !== undefined && ` vs CD ${t.cd}`}
          {t.exito !== undefined && (
            <strong className={`ml-1 ${t.exito ? 'text-green-300' : 'text-red-300'}`}>{t.exito ? '· éxito' : '· fallo'}</strong>
          )}
        </div>
        {t.pedidaPorDm && m.texto.includes('Daño') && <div className="mt-1 text-sm text-stone-300">{m.texto.slice(m.texto.indexOf('Daño'))}</div>}
        {especial === 'veinte' && <div className="mt-1 font-semibold text-amber-300">✨ ¡20 natural! ✨</div>}
        {especial === 'uno' && <div className="mt-1 font-semibold text-red-300">💀 Uno natural… algo sale muy mal</div>}
      </div>
    );
  }

  return (
    <div className={`max-w-prose ${m.ooc ? 'opacity-70' : ''}`}>
      <span className="font-semibold" style={{ color: color ?? '#fcd34d' }}>
        {m.accion && m.personaje ? m.personaje : m.autor}
      </span>
      {m.accion && m.personaje && m.personaje !== m.autor && <span className="ml-1 text-xs text-stone-400">({m.autor})</span>}
      {m.ooc && <span className="ml-1 text-xs text-stone-400">fuera del juego</span>}
      <p className={`whitespace-pre-wrap ${m.ooc ? 'italic text-stone-300' : 'text-stone-100'}`}>{m.texto}</p>
    </div>
  );
}
