import { conjuroPorId, objetoPorId, armaPorId, armaduraPorId } from '../../shared/contenido';
import { NOMBRE_RECURSO, recursoUsado, recursosMaximos, type Personaje } from '../../shared/personaje';
import type { EstadoJuego } from '../../shared/juego';
import { Termino } from './Termino';
import { urlImagen } from '../api';

export function Inventario({ p }: { p?: Personaje }) {
  if (!p) return <p className="text-stone-400">Aún no tienes personaje.</p>;
  return (
    <div className="space-y-3">
      <p className="text-lg">
        💰 <Termino id="oro">Oro</Termino>: <strong>{p.oro} po</strong>
      </p>
      <ul className="divide-y divide-stone-800 rounded-xl border border-stone-700">
        {p.equipo.map((o, i) => {
          const desc = o.descripcion ?? objetoPorId.get(o.id)?.descripcion;
          const arma = armaPorId.get(o.id);
          const armadura = armaduraPorId.get(o.id);
          return (
            <li key={`${o.id}-${i}`} className="flex gap-2 px-3 py-2">
              {o.imagen && <img src={urlImagen(o.imagen, true)} alt="" className="h-12 w-12 shrink-0 rounded object-cover" onError={(e) => (e.currentTarget.style.display = 'none')} />}
              <div className="min-w-0 flex-1">
              <div className="flex justify-between gap-2">
                <span>
                  {o.cantidad > 1 && <span className="tabular-nums">{o.cantidad} × </span>}
                  {o.nombre}
                </span>
                {o.equipado && <span className="text-xs text-amber-300">equipado</span>}
              </div>
              {(desc || arma || armadura) && (
                <p className="text-xs text-stone-400">
                  {arma && `${arma.dano} ${arma.tipoDano}${arma.alcance ? ` · alcance ${arma.alcance}` : ''}. `}
                  {armadura && (armadura.tipo === 'escudo' ? '+2 CA. ' : `CA ${armadura.ca} (${armadura.tipo}). `)}
                  {desc}
                </p>
              )}
              </div>
            </li>
          );
        })}
      </ul>
      <p className="text-xs text-stone-400">Para usar algo, díselo al DM en «¿Qué haces?».</p>
    </div>
  );
}

export function Conjuros({ p }: { p?: Personaje }) {
  if (!p) return <p className="text-stone-400">Aún no tienes personaje.</p>;
  const max = recursosMaximos(p);
  const ids = [...p.trucos, ...(p.clase === 'mago' ? p.preparados : p.conjuros)];
  return (
    <div className="space-y-4">
      {Object.keys(max).length > 0 && (
        <section>
          <h3 className="mb-1 font-serif text-lg text-amber-200">Recursos</h3>
          <ul className="space-y-1 text-sm">
            {Object.entries(max).map(([r, n]) => {
              const quedan = n - recursoUsado(p, r);
              return (
                <li key={r} className="flex items-center justify-between gap-2">
                  <span>{r.startsWith('espacio') ? <Termino id="espacio-conjuro">{NOMBRE_RECURSO[r]}</Termino> : NOMBRE_RECURSO[r]}</span>
                  <span className="tabular-nums" aria-label={`${quedan} de ${n}`}>
                    {n <= 6 ? '●'.repeat(quedan) + '○'.repeat(n - quedan) : `${quedan}/${n}`}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {ids.length === 0 ? (
        <p className="text-stone-400">Tu personaje no lanza conjuros (todavía).</p>
      ) : (
        <ul className="space-y-2">
          {ids.map((id) => {
            const c = conjuroPorId.get(id);
            if (!c) return null;
            return (
              <li key={id} className="rounded-xl border border-stone-700 bg-stone-900 p-2">
                <details>
                  <summary className="cursor-pointer">
                    <strong>{c.nombre}</strong>{' '}
                    <span className="text-xs text-stone-400">
                      {c.nivel ? `nivel ${c.nivel}` : 'truco'} · {c.zona}
                      {c.concentracion ? ' · concentración' : ''}
                    </span>
                  </summary>
                  <p className="mt-1 text-xs text-stone-400">
                    {c.tiempo} · {c.alcance} · {c.duracion}
                  </p>
                  <p className="mt-1 whitespace-pre-line text-sm text-stone-200">{c.descripcion}</p>
                  {c.nivelSuperior && <p className="mt-1 text-sm text-stone-300">A niveles superiores: {c.nivelSuperior}</p>}
                </details>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

const TITULOS = { mision: '🎯 Misiones', pista: '🔎 Pistas', personaje: '👤 Personajes' } as const;

export function Diario({ juego }: { juego: EstadoJuego }) {
  // Las notas del DM sobre los PNJ son suyas; las reglas que decidió sí se muestran, para que todos sepan cómo se juega.
  const reglas = juego.memoria.filter((m) => m.tipo === 'regla');
  if (!juego.diario.length && !reglas.length) return <p className="text-stone-400">El DM anotará aquí pistas, misiones y personajes importantes.</p>;
  return (
    <div className="space-y-4">
      {reglas.length > 0 && (
        <section>
          <h3 className="mb-1 font-serif text-lg text-amber-200">📏 Reglas de la mesa</h3>
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {reglas.map((r, i) => (
              <li key={i}>{r.texto}</li>
            ))}
          </ul>
        </section>
      )}
      {(['mision', 'pista', 'personaje'] as const).map((t) => {
        const xs = juego.diario.filter((d) => d.tipo === t);
        if (!xs.length) return null;
        return (
          <section key={t}>
            <h3 className="mb-1 font-serif text-lg text-amber-200">{TITULOS[t]}</h3>
            <ul className="list-disc space-y-1 pl-5 text-sm">
              {xs.map((d, i) => (
                <li key={i}>{d.texto}</li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
