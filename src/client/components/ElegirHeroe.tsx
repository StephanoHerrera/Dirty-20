import { useState } from 'react';
import { Check, Dices, Swords, UserRound } from 'lucide-react';
import { clasePorId, razaPorId } from '../../shared/contenido';
import type { Personaje } from '../../shared/personaje';
import { api, navegar } from '../api';
import { misPersonajes, paraLaMesa } from '../biblioteca';
import { AvisoError, Boton, Ventana } from '../ui';
import { Retrato } from './Medalla';

/**
 * «¿Con qué personaje quieres jugar?» al crear o unirte a una partida. Muestra «Mis personajes»
 * de este dispositivo; `null` es la otra opción (uno listo al azar, o elegir ya en la mesa).
 */
export function ElegirHeroe({
  valor,
  cambiar,
  otraOpcion,
  siNo = 'eliges o creas uno en la mesa',
}: {
  valor: string | null;
  cambiar: (id: string | null) => void;
  /** Texto de la opción sin personaje propio: «Uno listo, al azar» o «Elegir en la mesa». */
  otraOpcion: string;
  /** Lo mismo, para completar la frase «Si no, …» cuando todavía no tienes ninguno. */
  siNo?: string;
}) {
  const [lista] = useState(() => misPersonajes());
  if (!lista.length)
    return (
      <div className="aviso fam-amb flex items-center gap-3 px-3 py-2.5 text-[0.95rem]">
        <span className="insignia" aria-hidden>
          <UserRound />
        </span>
        <p className="leading-snug font-semibold">
          ¿Quieres jugar con un personaje propio?{' '}
          <button type="button" className="font-extrabold underline underline-offset-2" onClick={() => navegar('/personajes')}>
            Créalo en 2 minutos
          </button>{' '}
          y vuelve aquí. Si no, {siNo}.
        </p>
      </div>
    );
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-bold text-tinta-2">¿Con qué personaje quieres jugar?</legend>
      <div className="grid gap-2" role="radiogroup">
        {lista.map((g) => {
          const p = g.personaje;
          return (
            <button key={g.id} type="button" role="radio" aria-checked={valor === g.id} onClick={() => cambiar(g.id)} className="carta-tocable flex items-center gap-3 px-3 py-2">
              <Retrato nombre={p.nombre} clase={p.clase} color="#6d45bd" tam="sm" />
              <span className="min-w-0 flex-1 leading-tight">
                <strong className="block truncate">{p.nombre}</strong>
                <span className="text-sm text-tinta-3">
                  {razaPorId.get(p.raza)?.nombre} · {clasePorId.get(p.clase)?.nombre} {p.nivel}
                </span>
              </span>
              {valor === g.id && <Check className="anim-brotar size-6! stroke-[3.5] text-amb" aria-hidden />}
            </button>
          );
        })}
        <button type="button" role="radio" aria-checked={valor === null} onClick={() => cambiar(null)} className="carta-tocable flex items-center gap-3 px-3 py-2.5 font-bold">
          <Dices className="mx-2 size-6! text-violeta" /> <span className="flex-1">{otraOpcion}</span>
          {valor === null && <Check className="anim-brotar size-6! stroke-[3.5] text-amb" aria-hidden />}
        </button>
      </div>
    </fieldset>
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
 * «¿Con cuál juegas?». También se puede cerrar y elegir uno listo o crear otro desde «Hoja».
 */
export function ElegirEnLaMesa({ campanaId, cerrar }: { campanaId: string; cerrar: () => void }) {
  const [elegido, setElegido] = useState<string | null>(heroePorDefecto);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function jugar(salir: () => void) {
    const p = heroeElegido(elegido);
    if (!p) return salir();
    setOcupado(true);
    setError(null);
    try {
      await api(`/api/campanas/${campanaId}/personaje`, { personaje: p }, 'PUT');
      salir();
    } catch (e) {
      setError((e as Error).message);
      setOcupado(false);
    }
  }

  return (
    <Ventana
      titulo="Elige tu personaje"
      Icono={UserRound}
      ancho="30rem"
      cerrar={cerrar}
      pie={(salir) => (
        <Boton className="w-full" disabled={ocupado} onClick={() => void jugar(salir)}>
          {elegido && <Swords />} {elegido ? 'Jugar con este personaje' : 'Ver otras opciones'}
        </Boton>
      )}
    >
      <div className="space-y-3">
        <ElegirHeroe valor={elegido} cambiar={setElegido} otraOpcion="Elegir otro (uno listo o crear uno nuevo)" />
        <AvisoError texto={error} />
      </div>
    </Ventana>
  );
}
