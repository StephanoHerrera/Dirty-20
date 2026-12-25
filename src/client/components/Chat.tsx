import { useEffect, useRef, useState } from 'react';
import type { JugadorPublico, Mensaje } from '../../shared/types';

/** Quita el bloque de sugerencias del texto que llega en streaming. */
const sinSugerencias = (t: string) => t.split(/\n?\s*\**SUGERENCIAS/i)[0];

export function Chat({
  mensajes,
  jugadores,
  nuevosDesde,
  parcial,
  leer,
}: {
  mensajes: Mensaje[];
  jugadores: JugadorPublico[];
  nuevosDesde: number;
  parcial: string | null;
  /** Lee una narración en voz alta (si el navegador puede). */
  leer?: (texto: string) => void;
}) {
  const fin = useRef<HTMLDivElement>(null);
  const colores = new Map(jugadores.map((j) => [j.id, j.color]));

  useEffect(() => {
    fin.current?.scrollIntoView({ block: 'end' });
  }, [mensajes.length, parcial]);

  return (
    <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4 break-words" role="log" aria-live="polite" aria-label="Narración y chat">
      {mensajes.length === 0 && <p className="mt-8 text-center text-stone-400"><span className="mb-1 block text-3xl" aria-hidden>🕯️</span>La aventura está por empezar…</p>}
      {mensajes.map((m) => (
        <Burbuja key={m.id} m={m} color={m.autorId ? colores.get(m.autorId) : undefined} nuevo={m.id > nuevosDesde} leer={leer} />
      ))}
      {parcial !== null && (
        <div className="pergamino max-w-prose rounded-2xl rounded-tl-md px-4 py-3" aria-busy="true">
          <EtiquetaDM />
          <p className="narracion whitespace-pre-wrap font-serif text-lg leading-relaxed text-stone-50">
            {sinSugerencias(parcial) || '…'}
            <span className="ml-1 inline-block animate-pulse motion-reduce:animate-none">▍</span>
          </p>
        </div>
      )}
      <div ref={fin} />
    </div>
  );
}

function Burbuja({ m, color, nuevo, leer }: { m: Mensaje; color?: string; nuevo: boolean; leer?: (texto: string) => void }) {
  if (m.tipo === 'narracion')
    return (
      <div className="pergamino max-w-prose rounded-2xl rounded-tl-md px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <EtiquetaDM />
          {leer && (
            <button type="button" onClick={() => leer(m.texto)} className="rounded-full px-2 py-0.5 text-sm text-stone-400 hover:bg-stone-800 hover:text-stone-100" aria-label="Leer en voz alta" title="Leer en voz alta">
              🔊
            </button>
          )}
        </div>
        <p className="narracion whitespace-pre-wrap font-serif text-lg leading-relaxed text-stone-50">{m.texto}</p>
      </div>
    );

  if (m.resumenSesion) return <TarjetaSesion m={m} />;
  if (m.tipo === 'sistema')
    return (
      <p className="mx-auto w-fit max-w-[92%] rounded-2xl bg-stone-900/70 px-3 py-1 text-center text-sm text-stone-300 ring-1 ring-stone-800">{m.texto}</p>
    );

  if (m.tipo === 'tirada' && m.tirada) return <TarjetaTirada m={m} color={color} nuevo={nuevo} />;

  return (
    <div
      className={`max-w-prose rounded-2xl rounded-tl-md border-l-4 px-3.5 py-2 ${m.ooc ? 'bg-stone-900/40 opacity-80' : 'bg-stone-900/80'}`}
      style={{ borderColor: color ?? '#fac863' }}
    >
      <span className="font-bold" style={{ color: color ?? '#fac863' }}>
        {m.accion && m.personaje ? m.personaje : m.autor}
      </span>
      {m.accion && m.personaje && m.personaje !== m.autor && <span className="ml-1 text-xs text-stone-400">({m.autor})</span>}
      {m.ooc && <span className="ml-1 text-xs text-stone-400">fuera del juego</span>}
      <p className={`whitespace-pre-wrap ${m.ooc ? 'italic text-stone-300' : 'text-stone-100'}`}>{m.texto}</p>
    </div>
  );
}

function EtiquetaDM() {
  return <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/15 px-2 py-0.5 text-xs font-bold tracking-wide text-amber-300 uppercase">🧙 DM</span>;
}

/** La cuenta sin el «= total» final (el total ya va en grande). Vacía si no aporta nada: un solo dado sin bono. */
export function desglose(t: NonNullable<Mensaje['tirada']>) {
  if (t.dados.length <= 1 && !t.modificador && !t.descartados.length) return '';
  return t.texto.replace(/\s*=\s*-?\d+\s*$/, '').replace(/^\((.*)\)$/, '$1');
}

/**
 * Cada dato una sola vez: quién y qué tiró arriba, el total en grande, la cuenta solo si tiene
 * algo que sumar, y contra qué (CD o CA) junto con el resultado.
 */
function TarjetaTirada({ m, color, nuevo }: { m: Mensaje; color?: string; nuevo: boolean }) {
  const t = m.tirada!;
  const especial = t.natural20 ? 'veinte' : t.natural1 ? 'uno' : null;
  const ca = m.texto.match(/vs CA (\d+)/)?.[1];
  const esAtaque = !!ca;
  const dano = t.pedidaPorDm && m.texto.includes('Daño') ? m.texto.slice(m.texto.indexOf('Daño')).trim() : '';
  const cuenta = desglose(t);
  // Tiro libre: lo que se tiró (1d20+3 con ventaja). Pedida: para qué (Percepción, Espada → Goblin).
  const que = t.etiqueta || t.formula;
  return (
    <div
      className={`mx-auto max-w-sm rounded-2xl border px-3 py-2 text-center shadow-[0_8px_20px_-12px_rgb(0_0_0/0.7)] ${
        especial === 'veinte' ? 'border-amber-400 bg-amber-950/50' : especial === 'uno' ? 'border-red-700 bg-red-950/50' : 'border-stone-700 bg-stone-900/90'
      } ${nuevo ? 'anim-rodar' : ''} ${nuevo && especial === 'veinte' ? 'anim-brillo' : ''}`}
    >
      <div className="flex items-baseline justify-center gap-1.5 text-sm">
        <span className="font-semibold" style={{ color: color ?? '#fca5a5' }}>
          {m.autor}
        </span>
        <span className="text-stone-300">· {que}</span>
        {!t.pedidaPorDm && (
          <span className="rounded bg-stone-700 px-1.5 text-xs text-stone-300" title="Lo tiró por su cuenta: no resuelve nada en la historia">
            libre
          </span>
        )}
      </div>
      <div className={`font-serif text-4xl leading-tight font-bold ${especial === 'uno' && nuevo ? 'anim-temblor' : ''}`}>{t.total}</div>
      {/* La cuenta solo si hay algo que sumar; en las pedidas, con su fórmula (1d20+3: 13 + 3). */}
      {cuenta && <div className="text-xs text-stone-400 tabular-nums">{t.etiqueta ? `${t.formula}: ${cuenta}` : cuenta}</div>}
      {(t.exito !== undefined || t.cd !== undefined || ca) && (
        <div className="text-sm">
          <span className="text-stone-400">{ca ? `vs CA ${ca}` : t.cd !== undefined ? `CD ${t.cd}` : ''}</span>
          {t.exito !== undefined && (
            <strong className={`ml-1.5 ${t.exito ? 'text-green-300' : 'text-red-300'}`}>
              {esAtaque ? (t.natural20 && t.exito ? '💥 ¡Crítico!' : t.exito ? '💥 Impacta' : '🛡️ Falla') : t.exito ? '✅ Éxito' : '❌ Fallo'}
            </strong>
          )}
        </div>
      )}
      {t.razon && <div className="text-xs text-sky-200">ℹ️ {t.razon}</div>}
      {dano && <div className="mt-0.5 text-sm text-stone-300">🩸 {dano}</div>}
      {especial === 'veinte' && !(esAtaque && t.exito) && <div className="text-sm font-semibold text-amber-300">✨ ¡20 natural!</div>}
      {especial === 'uno' && <div className="text-sm font-semibold text-red-300">💀 1 natural… algo sale muy mal</div>}
    </div>
  );
}

/** Tarjeta de fin de sesión: qué pasó, la experiencia y los momentos destacados, lista para compartir. */
function TarjetaSesion({ m }: { m: Mensaje }) {
  const r = m.resumenSesion!;
  const [copiado, setCopiado] = useState(false);
  async function compartir() {
    try {
      if (navigator.share) await navigator.share({ text: m.texto });
      else {
        await navigator.clipboard.writeText(m.texto);
        setCopiado(true);
      }
    } catch {
      // Cancelado o sin permiso: no pasa nada.
    }
  }
  return (
    <article className="mx-auto max-w-md space-y-2 rounded-2xl border border-amber-500/70 bg-gradient-to-b from-amber-950/60 to-stone-950 p-4" aria-label="Resumen de la sesión">
      <header className="text-center">
        <p className="text-xs tracking-widest text-amber-300/80 uppercase">Fin de la sesión {r.numero}</p>
        <h3 className="font-serif text-xl text-amber-200">📜 {r.campana}</h3>
      </header>
      <p className="font-serif leading-relaxed text-stone-100">{r.historia}</p>
      {r.xp.length > 0 && (
        <p className="text-sm text-amber-100">
          ⭐ {r.xp.map((x) => `${x.nombre} +${x.xp} PX`).join(' · ')}
        </p>
      )}
      {r.destacados.length > 0 && (
        <ul className="space-y-0.5 text-sm text-stone-200">
          {r.destacados.map((d) => (
            <li key={d}>{d}</li>
          ))}
        </ul>
      )}
      {r.frase && <blockquote className="border-l-2 border-amber-500 pl-2 text-sm text-amber-50 italic">💬 {r.frase}</blockquote>}
      <div className="text-center">
        <button type="button" onClick={() => void compartir()} className="rounded-xl bg-green-800 px-3 py-1.5 text-sm text-green-50 hover:bg-green-700">
          {copiado ? '✅ Copiado: pégalo en WhatsApp' : '📲 Compartir en el grupo'}
        </button>
      </div>
    </article>
  );
}
