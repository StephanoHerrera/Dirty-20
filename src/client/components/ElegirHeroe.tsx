import { useEffect, useRef, useState } from 'react';
import { clasePorId, razaPorId } from '../../shared/contenido';
import type { Personaje } from '../../shared/personaje';
import { api, navegar } from '../api';
import { misPersonajes, paraLaMesa, type PersonajeGuardado } from '../biblioteca';
import { AvisoError, Boton } from '../ui';
import { Retrato } from './Hoja';

/**
 * «¿Con qué personaje quieres jugar?» al crear o unirte a una partida. Muestra «Mis personajes»
 * de este dispositivo; `null` es la otra opción (uno listo al azar, o elegir ya en la mesa).
 */
export function ElegirHeroe({
  valor,
  cambiar,
  otraOpcion,
}: {
  valor: string | null;
  cambiar: (id: string | null) => void;
  /** Texto de la opción sin personaje propio: «Uno listo al azar» o «Elegir en la mesa». */
  otraOpcion: string;
}) {
  const [lista] = useState(() => misPersonajes());
  if (!lista.length)
    return (
      <p className="rounded-lg border border-dashed border-stone-700 p-3 text-sm text-stone-300">
        🧙 ¿Quieres jugar con un personaje propio?{' '}
        <button type="button" className="font-semibold text-amber-300 underline" onClick={() => navegar('/personajes')}>
          Créalo en 2 minutos
        </button>{' '}
        y vuelve aquí. Si no, {otraOpcion.toLowerCase()}.
      </p>
    );
  return (
    <fieldset>
      <legend className="mb-1 text-sm font-medium text-stone-300">¿Con qué personaje quieres jugar?</legend>
      <div className="grid gap-1.5" role="radiogroup">
        {lista.map((g) => (
          <Fila key={g.id} g={g} elegida={valor === g.id} onClick={() => cambiar(g.id)} />
        ))}
        <button
          type="button"
          role="radio"
          aria-checked={valor === null}
          onClick={() => cambiar(null)}
          className={`rounded-lg border px-3 py-2 text-left text-sm ${valor === null ? 'border-amber-400 bg-amber-950/40' : 'border-stone-700 hover:border-stone-500'}`}
        >
          🎲 {otraOpcion}
        </button>
      </div>
    </fieldset>
  );
}

function Fila({ g, elegida, onClick }: { g: PersonajeGuardado; elegida: boolean; onClick: () => void }) {
  const p = g.personaje;
  return (
    <button
      type="button"
      role="radio"
      aria-checked={elegida}
      onClick={onClick}
      className={`flex items-center gap-3 rounded-lg border px-3 py-2 text-left ${elegida ? 'border-amber-400 bg-amber-950/40' : 'border-stone-700 hover:border-stone-500'}`}
    >
      <Retrato nombre={p.nombre} tam="sm" />
      <span className="min-w-0 flex-1">
        <strong className="block truncate">{p.nombre}</strong>
        <span className="text-xs text-amber-200">
          {razaPorId.get(p.raza)?.nombre} · {clasePorId.get(p.clase)?.nombre} {p.nivel}
        </span>
      </span>
      {elegida && <span aria-hidden>✅</span>}
    </button>
  );
}

/** El personaje elegido, listo para mandarlo al servidor (o nada). */
export const heroeElegido = (id: string | null): Personaje | undefined => {
  const g = id ? misPersonajes().find((x) => x.id === id) : undefined;
  return g ? paraLaMesa(g.personaje) : undefined;
};

/** Por defecto, el último que editaste (si tienes alguno). */
export const heroePorDefecto = () => misPersonajes()[0]?.id ?? null;

/**
 * Ventana que aparece al entrar a una mesa sin personaje, si tienes alguno guardado:
 * «¿Con cuál juegas?». También se puede cerrar y elegir uno listo o crear otro desde «Mi hoja».
 */
export function ElegirEnLaMesa({ campanaId, cerrar }: { campanaId: string; cerrar: () => void }) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const [elegido, setElegido] = useState<string | null>(heroePorDefecto);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => {
    dialogo.current?.showModal();
  }, []);

  async function jugar() {
    const p = heroeElegido(elegido);
    if (!p) return dialogo.current?.close();
    setOcupado(true);
    setError(null);
    try {
      await api(`/api/campanas/${campanaId}/personaje`, { personaje: p }, 'PUT');
      dialogo.current?.close();
    } catch (e) {
      setError((e as Error).message);
      setOcupado(false);
    }
  }

  return (
    <dialog ref={dialogo} onClose={cerrar} className="m-auto w-[min(28rem,calc(100vw-2rem))] rounded-2xl border border-stone-700 bg-stone-950 p-0 text-stone-100 backdrop:bg-black/70">
      <div className="max-h-[85vh] space-y-4 overflow-y-auto p-5">
        <h2 className="font-serif text-2xl text-amber-300">🧙 Elige tu personaje</h2>
        <ElegirHeroe valor={elegido} cambiar={setElegido} otraOpcion="Elegir otro (uno listo o crear uno nuevo)" />
        <AvisoError texto={error} />
        <Boton className="w-full" disabled={ocupado} onClick={jugar}>
          {elegido ? '⚔️ Jugar con este personaje' : 'Ver otras opciones'}
        </Boton>
      </div>
    </dialog>
  );
}
