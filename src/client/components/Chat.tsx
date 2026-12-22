import { useEffect, useRef } from 'react';
import type { JugadorPublico, Mensaje } from '../../shared/types';

export function Chat({ mensajes, jugadores, nuevosDesde }: { mensajes: Mensaje[]; jugadores: JugadorPublico[]; nuevosDesde: number }) {
  const fin = useRef<HTMLDivElement>(null);
  const colores = new Map(jugadores.map((j) => [j.id, j.color]));

  useEffect(() => {
    fin.current?.scrollIntoView({ block: 'end' });
  }, [mensajes.length]);

  return (
    <div className="flex-1 space-y-3 overflow-y-auto p-4" role="log" aria-live="polite" aria-label="Narración y chat">
      {mensajes.length === 0 && <p className="text-center text-stone-500">Aún no pasa nada. Saluda o tira un dado.</p>}
      {mensajes.map((m) => (
        <Burbuja key={m.id} m={m} color={m.autorId ? colores.get(m.autorId) : undefined} nuevo={m.id > nuevosDesde} />
      ))}
      <div ref={fin} />
    </div>
  );
}

function Burbuja({ m, color, nuevo }: { m: Mensaje; color?: string; nuevo: boolean }) {
  if (m.tipo === 'sistema') return <p className="text-center text-sm italic text-stone-400">{m.texto}</p>;

  if (m.tipo === 'tirada' && m.tirada) {
    const t = m.tirada;
    const especial = t.natural20 ? 'veinte' : t.natural1 ? 'uno' : null;
    return (
      <div
        className={`mx-auto max-w-sm rounded-xl border p-3 text-center ${
          especial === 'veinte'
            ? 'border-amber-400 bg-amber-950/50'
            : especial === 'uno'
              ? 'border-red-700 bg-red-950/50'
              : 'border-stone-700 bg-stone-900'
        } ${nuevo ? 'anim-rodar' : ''} ${nuevo && especial === 'veinte' ? 'anim-brillo' : ''}`}
      >
        <div className="flex items-center justify-between text-sm">
          <span className="font-semibold" style={{ color }}>{m.autor}</span>
          <span className={`rounded px-1.5 text-xs ${t.pedidaPorDm ? 'bg-amber-400 text-stone-950' : 'bg-stone-700 text-stone-300'}`}>
            {t.pedidaPorDm ? 'pedida por el DM' : 'tiro libre'}
          </span>
        </div>
        {t.etiqueta && <div className="text-sm text-stone-300">{t.etiqueta}</div>}
        <div className="text-sm text-stone-400">{t.formula}</div>
        <div className={`font-serif text-4xl font-bold ${especial === 'uno' && nuevo ? 'anim-temblor' : ''}`}>{t.total}</div>
        <div className="text-stone-300 tabular-nums">{t.texto}</div>
        {especial === 'veinte' && <div className="mt-1 font-semibold text-amber-300">✨ ¡20 natural! ✨</div>}
        {especial === 'uno' && <div className="mt-1 font-semibold text-red-300">💀 Uno natural… algo sale muy mal</div>}
      </div>
    );
  }

  return (
    <div className="max-w-prose">
      <span className="font-semibold" style={{ color: color ?? '#fcd34d' }}>
        {m.autor}
      </span>
      <p className="whitespace-pre-wrap text-stone-100">{m.texto}</p>
    </div>
  );
}
