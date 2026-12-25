import { clasePorId, conjuroPorId } from '../../shared/contenido';
import { calcular } from '../../shared/personaje';
import type { EstadoSala } from '../../shared/types';
import { BarraVida, Retrato } from './Hoja';
import { Termino } from './Termino';
import { EMOJI_CONDICION } from '../../shared/condiciones';

export function Grupo({ estado }: { estado: EstadoSala }) {
  const c = estado.juego.combate;
  const actual = c?.orden[c.turno];
  return (
    <div className="space-y-4">
      <section>
        <h2 className="mb-2 font-serif text-lg text-amber-200">El grupo</h2>
        <ul className="flex flex-wrap gap-2 md:flex-col md:flex-nowrap">
          {estado.jugadores.map((j) => {
            const fila = estado.personajes.find((x) => x.jugadorId === j.id);
            const pj = fila?.personaje;
            const hoja = pj ? calcular(pj) : null;
            const enTurno = actual?.tipo === 'pj' && actual.id === fila?.id;
            return (
              <li
                key={j.id}
                className={`min-w-52 flex-1 rounded-lg px-3 py-2 md:min-w-0 md:flex-none ${enTurno ? 'bg-amber-950/60 ring-2 ring-amber-400' : 'bg-stone-900'} ${j.ausente ? 'opacity-50' : ''}`}
              >
                <div className="flex items-center gap-2">
                  <Retrato nombre={pj?.nombre ?? j.nombre} color={j.color} tam="sm" imagen={pj?.identidad.imagen} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className={`h-2 w-2 shrink-0 rounded-full ${j.conectado ? 'bg-green-400' : 'bg-stone-600'}`} title={j.conectado ? 'conectado' : 'desconectado'} />
                      <span className="truncate font-semibold" style={{ color: j.color }} title={pj?.nombre ?? j.nombre}>
                        {pj?.nombre ?? j.nombre}
                      </span>
                      {pj?.estado?.inspirado && (
                        <span className="flex-none" title="Tiene inspiración: puede tirar con ventaja una vez" aria-label="Tiene inspiración">
                          ✨
                        </span>
                      )}
                      {pj?.estado?.concentracion && (
                        <span className="flex-none" title={`Concentrado en ${conjuroPorId.get(pj.estado.concentracion)?.nombre ?? pj.estado.concentracion}: si le pegan, tira para no perderlo`} aria-label="Concentrado">
                          🧠
                        </span>
                      )}
                    </div>
                    <div className="truncate text-xs text-stone-400" title={`${pj ? `${clasePorId.get(pj.clase)?.nombre} ${pj.nivel} · ` : ''}${j.nombre}${j.anfitrion ? ' · anfitrión' : ''}`}>
                      {pj ? `${clasePorId.get(pj.clase)?.nombre} ${pj.nivel} · ` : ''}
                      {j.nombre}
                      {j.anfitrion ? ' · anfitrión' : ''}
                      {j.id === estado.yo ? ' (tú)' : ''}
                      {j.ausente ? ' · ausente' : ''}
                    </div>
                  </div>
                  {hoja && (
                    <span className="rounded border border-stone-600 px-1.5 text-center text-xs" title="Clase de Armadura">
                      <Termino id="ca">CA</Termino>
                      <span className="block text-base font-bold">{hoja.ca}</span>
                    </span>
                  )}
                </div>
                {pj && hoja && (
                  <div className="mt-1.5">
                    <BarraVida pv={pj.estado?.pv ?? hoja.pvMax} max={hoja.pvMax} temp={pj.estado?.pvTemp} />
                    {!!pj.estado?.condiciones.length && <div className="mt-1 text-xs text-red-300">{pj.estado.condiciones.map((c) => <Termino key={c} id={c}>{`${EMOJI_CONDICION[c] ?? ''} ${c}`.trim()}</Termino>).reduce<React.ReactNode[]>((a, x, i) => (i ? [...a, ', ', x] : [x]), [])}</div>}
                    {pj.estado?.pv === 0 && !pj.estado.condiciones.includes('estable') && !pj.estado.condiciones.includes('muerto') && (
                      <div className="mt-1 text-xs text-stone-300" aria-label={`Salvaciones de muerte: ${pj.estado.salvacionesMuerte.exitos} éxitos, ${pj.estado.salvacionesMuerte.fallos} fallos`}>
                        <Termino id="salvacion-muerte">💀 Muerte</Termino>: ✔ {'●'.repeat(pj.estado.salvacionesMuerte.exitos)}{'○'.repeat(3 - pj.estado.salvacionesMuerte.exitos)} ✘ {'●'.repeat(pj.estado.salvacionesMuerte.fallos)}{'○'.repeat(3 - pj.estado.salvacionesMuerte.fallos)}
                      </div>
                    )}
                  </div>
                )}
                {!pj && <div className="mt-1 text-xs italic text-stone-400">Sin personaje todavía</div>}
              </li>
            );
          })}
        </ul>
      </section>

      {c && (
        <section>
          <h2 className="mb-2 font-serif text-lg text-amber-200">
            <Termino id="iniciativa">Iniciativa</Termino> · ronda {c.ronda}
          </h2>
          <ol className="space-y-1 text-sm">
            {c.orden.map((x, i) => {
              const m = x.tipo === 'monstruo' ? estado.juego.monstruos.find((y) => y.id === x.id) : undefined;
              const fuera = m && m.pv <= 0;
              return (
                <li
                  key={x.id}
                  aria-current={i === c.turno ? 'step' : undefined}
                  className={`flex items-center gap-2 rounded px-2 py-1 ${i === c.turno ? 'bg-amber-400 font-semibold text-stone-950' : 'bg-stone-900'} ${fuera ? 'line-through opacity-50' : ''}`}
                >
                  <span className="w-6 text-right tabular-nums">{x.iniciativa}</span>
                  <span className="flex-1 truncate">
                    {x.tipo === 'monstruo' ? '👹 ' : ''}
                    {x.nombre}
                  </span>
                </li>
              );
            })}
          </ol>
        </section>
      )}

      {estado.juego.monstruos.length > 0 && (
        <section>
          <h2 className="mb-2 font-serif text-lg text-amber-200">Enemigos</h2>
          <ul className="space-y-2">
            {estado.juego.monstruos.map((m) => (
              <li key={m.id} className={`rounded-lg bg-stone-900 px-3 py-2 ${m.pv <= 0 ? 'opacity-50' : ''}`}>
                <div className="flex justify-between text-sm">
                  <span className="font-semibold text-red-200">{m.nombre}</span>
                  <span className="text-stone-400">CA {m.ca}</span>
                </div>
                <BarraVida pv={m.pv} max={m.pvMax} />
                {m.condiciones.length > 0 && <div className="text-xs text-red-300">{m.condiciones.join(', ')}</div>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
