import { useRef, useState, type FormEvent } from 'react';
import type { EstadoSala } from '../../shared/types';
import { conSigno } from '../../shared/personaje';
import { Boton } from '../ui';
import type { Respuesta } from '../useSala';

const RAPIDOS = [
  ['⚔️', 'Atacar', 'Ataco a '],
  ['✨', 'Lanzar conjuro', 'Lanzo el conjuro '],
  ['🎒', 'Usar objeto', 'Uso '],
  ['💬', 'Hablar', 'Le digo: «'],
  ['🔍', 'Investigar', 'Investigo '],
  ['🏕️', 'Descansar', 'Propongo un descanso corto'],
] as const;

interface Props {
  estado: EstadoSala;
  esAnfitrion: boolean;
  tengoPersonaje: boolean;
  accion: (texto: string, ooc?: boolean) => Promise<Respuesta>;
  tirarPendiente: (id: string) => Promise<Respuesta>;
  forzar: () => Promise<Respuesta>;
  reintentar: () => Promise<Respuesta>;
  iniciar: () => Promise<Respuesta>;
}

export function BarraAcciones({ estado, esAnfitrion, tengoPersonaje, accion, tirarPendiente, forzar, reintentar, iniciar }: Props) {
  const [texto, setTexto] = useState('');
  const [ooc, setOoc] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const entrada = useRef<HTMLInputElement>(null);
  const j = estado.juego;
  const misTiradas = j.tiradasPendientes.filter((t) => t.jugadorId === estado.yo);
  const otrasTiradas = j.tiradasPendientes.filter((t) => t.jugadorId !== estado.yo);
  const yaActue = j.acciones.some((a) => a.jugadorId === estado.yo);

  const nombreJugador = (id: string) => estado.jugadores.find((x) => x.id === id)?.nombre ?? '?';
  const conPersonaje = estado.personajes.filter((p) => !estado.jugadores.find((x) => x.id === p.jugadorId)?.ausente);
  const faltan = j.combate
    ? []
    : conPersonaje.filter((p) => !j.acciones.some((a) => a.jugadorId === p.jugadorId)).map((p) => nombreJugador(p.jugadorId));
  const turno = j.combate?.orden[j.combate.turno];

  async function ejecutar(f: () => Promise<Respuesta>) {
    setOcupado(true);
    const r = await f();
    setError(r.ok ? null : r.error);
    setOcupado(false);
    return r.ok;
  }

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (!texto.trim()) return;
    if (await ejecutar(() => accion(texto, ooc || !tengoPersonaje))) setTexto('');
  }

  function preparar(t: string) {
    setTexto(t);
    setOoc(false);
    entrada.current?.focus();
  }

  return (
    <div className="space-y-2 border-t border-stone-800 bg-stone-950 p-3">
      {/* Estado del DM */}
      {estado.pausada && <Aviso tono="ambar">⏸️ Partida en pausa. {esAnfitrion ? 'Reanúdala desde el menú del anfitrión.' : 'Esperen al anfitrión.'}</Aviso>}
      {j.dm === 'pensando' && <Aviso tono="ambar">🪶 El DM está pensando…</Aviso>}
      {j.dm === 'error' && (
        <Aviso tono="rojo">
          No se pudo hablar con la IA: {j.error}. No se perdió nada.{' '}
          <Boton variante="secundario" className="ml-2 py-1" disabled={ocupado} onClick={() => ejecutar(reintentar)}>
            Reintentar
          </Boton>
        </Aviso>
      )}
      {j.dm === 'sin_presupuesto' && (
        <Aviso tono="rojo">
          💸 Se alcanzó el tope de gasto mensual (US${estado.gasto.tope}). El DM queda en pausa.{' '}
          {esAnfitrion && (
            <Boton variante="secundario" className="ml-2 py-1" disabled={ocupado} onClick={() => ejecutar(reintentar)}>
              Reintentar
            </Boton>
          )}
        </Aviso>
      )}
      {!j.iniciada && (
        <Aviso tono="ambar">
          {esAnfitrion ? (
            <>
              Cuando todos tengan personaje, empiecen la aventura.{' '}
              <Boton className="ml-2 py-1" disabled={ocupado || j.dm === 'pensando'} onClick={() => ejecutar(iniciar)}>
                ⚔️ Empezar aventura
              </Boton>
            </>
          ) : (
            'Esperando a que el anfitrión empiece la aventura. Mientras, pueden platicar.'
          )}
        </Aviso>
      )}

      {/* Tiradas pedidas por el DM */}
      {misTiradas.map((t) => (
        <Boton key={t.id} className="w-full py-3 text-xl" disabled={ocupado} onClick={() => ejecutar(() => tirarPendiente(t.id))}>
          🎲 {t.etiqueta} ({conSigno(t.bono)}){t.modo !== 'normal' ? ` con ${t.modo}` : ''}
        </Boton>
      ))}
      {otrasTiradas.length > 0 && <p className="text-sm text-stone-300">Esperando tirada: {otrasTiradas.map((t) => `${t.nombre} (${t.etiqueta.replace('Tira ', '')})`).join(', ')}</p>}

      {/* Sugerencias y botones rápidos */}
      {j.iniciada && j.sugerencias.length > 0 && (
        <div className="flex flex-wrap gap-1.5" aria-label="Acciones sugeridas">
          {j.sugerencias.map((s) => (
            <button key={s} type="button" onClick={() => preparar(s)} className="rounded-full border border-amber-700/70 bg-amber-950/30 px-3 py-1 text-sm text-amber-100 hover:bg-amber-900/40">
              {s}
            </button>
          ))}
        </div>
      )}
      <div className="flex flex-wrap gap-1.5" aria-label="Acciones rápidas">
        {RAPIDOS.map(([icono, nombre, prefijo]) => (
          <button key={nombre} type="button" onClick={() => preparar(prefijo)} className="rounded-lg bg-stone-800 px-2.5 py-1 text-sm hover:bg-stone-700">
            {icono} {nombre}
          </button>
        ))}
      </div>

      <form onSubmit={enviar} className="flex flex-wrap gap-2">
        <label htmlFor="que-haces" className="sr-only">
          ¿Qué haces?
        </label>
        <input
          id="que-haces"
          ref={entrada}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          maxLength={1000}
          placeholder={ooc || !tengoPersonaje ? 'Mensaje para la mesa (fuera del juego)…' : '¿Qué haces?'}
          className="min-w-0 flex-1 rounded-lg border border-stone-600 bg-stone-900 px-3 py-2"
        />
        <label className="flex items-center gap-1 text-sm text-stone-300" title="Los mensajes fuera del juego no los lee el DM">
          <input type="checkbox" className="accent-amber-400" checked={ooc || !tengoPersonaje} disabled={!tengoPersonaje} onChange={(e) => setOoc(e.target.checked)} />
          Fuera del juego
        </label>
        <Boton type="submit" disabled={!texto.trim() || ocupado}>
          Enviar
        </Boton>
      </form>

      {/* ¿A quién esperamos? */}
      {j.iniciada && j.dm === 'libre' && !estado.pausada && j.acciones.length > 0 && !j.tiradasPendientes.length && (
        <p className="flex flex-wrap items-center gap-2 text-sm text-stone-300">
          {faltan.length ? `Esperando a ${faltan.join(', ')}…` : 'Listo para el DM.'}
          <Boton variante="secundario" className="py-1 text-sm" disabled={ocupado} onClick={() => ejecutar(forzar)}>
            Que el DM responda ya
          </Boton>
        </p>
      )}
      {turno && <p className="text-sm text-stone-300">⚔️ Turno de <strong>{turno.nombre}</strong>{yaActue ? ' · ya enviaste tu acción' : ''}</p>}
      {error && (
        <p role="alert" className="text-sm text-red-300">
          {error}
        </p>
      )}
    </div>
  );
}

function Aviso({ tono, children }: { tono: 'ambar' | 'rojo'; children: React.ReactNode }) {
  return (
    <div className={`rounded-lg border px-3 py-2 text-sm ${tono === 'rojo' ? 'border-red-800 bg-red-950/50 text-red-100' : 'border-amber-800 bg-amber-950/40 text-amber-100'}`} role="status">
      {children}
    </div>
  );
}
