import { useEffect, useRef, useState, type FormEvent } from 'react';
import { api, navegar, recordarCampana } from '../api';
import { useSala } from '../useSala';
import { Chat } from '../components/Chat';
import { Dados } from '../components/Dados';
import { sonido } from '../sonido';
import { AvisoError, Boton, Pantalla, Tarjeta } from '../ui';
import { FormEntrar } from './FormEntrar';
import type { Mensaje } from '../../shared/types';
import { MiPersonaje } from '../components/MiPersonaje';
import { BarraVida, Retrato } from '../components/Hoja';
import { Termino } from '../components/Termino';
import { calcular } from '../../shared/personaje';
import { clasePorId } from '../../shared/contenido';

interface InfoCampana {
  id: string;
  nombre: string;
  jugadores: string[];
  yo: string | null;
}

export function Mesa({ campanaId }: { campanaId: string }) {
  const [info, setInfo] = useState<InfoCampana | null>(null);
  const [error, setError] = useState<string | null>(null);

  const cargar = () =>
    api<InfoCampana>(`/api/campanas/${campanaId}`)
      .then((c) => {
        setInfo(c);
        recordarCampana({ id: c.id, nombre: c.nombre });
      })
      .catch((e) => setError(e.message));

  useEffect(() => {
    cargar();
  }, [campanaId]);

  if (error) {
    return (
      <Pantalla>
        <AvisoError texto={error} />
        <Boton variante="secundario" onClick={() => navegar('/')}>Volver al inicio</Boton>
      </Pantalla>
    );
  }
  if (!info) return <Pantalla><p className="text-center text-stone-400">Cargando…</p></Pantalla>;
  if (!info.yo) {
    return (
      <Pantalla>
        <Tarjeta titulo={info.nombre}>
          <FormEntrar campanaId={campanaId} texto="Entra con tu nombre y PIN." alEntrar={cargar} />
        </Tarjeta>
      </Pantalla>
    );
  }
  return <Sala campanaId={campanaId} />;
}

function Sala({ campanaId }: { campanaId: string }) {
  const alMensaje = (m: Mensaje) => {
    if (m.tipo === 'tirada' && m.tirada) sonido.dados(m.tirada.natural20 ? 'veinte' : m.tirada.natural1 ? 'uno' : 'normal');
  };
  const { estado, conectado, error, chat, tirar } = useSala(campanaId, alMensaje);
  const [texto, setTexto] = useState('');
  const [errorChat, setErrorChat] = useState<string | null>(null);
  const [conSonido, setConSonido] = useState(sonido.activo());
  const [copiado, setCopiado] = useState(false);
  const [pestana, setPestana] = useState<'hoja' | 'dados'>('hoja');
  // Solo se animan los mensajes que llegan después de cargar (no el historial).
  const nuevosDesde = useRef<number | null>(null);
  if (estado && nuevosDesde.current === null) nuevosDesde.current = estado.mensajes.at(-1)?.id ?? 0;

  if (error) {
    return (
      <Pantalla>
        <AvisoError texto={error} />
        <Boton variante="secundario" onClick={() => navegar('/')}>Volver al inicio</Boton>
      </Pantalla>
    );
  }
  if (!estado) return <Pantalla><p className="text-center text-stone-400">Conectando con la mesa…</p></Pantalla>;

  const miPersonaje = estado.personajes.find((x) => x.jugadorId === estado.yo)?.personaje;
  const enlace = estado.campana.invitacion ? `${location.origin}/unirse/${estado.campana.invitacion}` : null;

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (!texto.trim()) return;
    const r = await chat(texto);
    if (r.ok) {
      setTexto('');
      setErrorChat(null);
    } else setErrorChat(r.error);
  }

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center gap-3 border-b border-stone-800 px-4 py-2">
        <button onClick={() => navegar('/')} className="font-serif text-xl text-amber-300" aria-label="Ir al inicio">
          🎲
        </button>
        <h1 className="flex-1 truncate font-serif text-xl">{estado.campana.nombre}</h1>
        {!conectado && <span className="rounded bg-red-900 px-2 py-0.5 text-sm">Reconectando…</span>}
        <button
          onClick={() => {
            sonido.alternar();
            setConSonido(sonido.activo());
          }}
          className="rounded-md px-2 py-1 hover:bg-stone-800"
          aria-label={conSonido ? 'Silenciar dados' : 'Activar sonido de dados'}
          aria-pressed={!conSonido}
        >
          {conSonido ? '🔊' : '🔇'}
        </button>
      </header>

      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <aside className="border-b border-stone-800 p-4 md:w-64 md:border-r md:border-b-0" aria-label="Grupo">
          <h2 className="mb-2 font-serif text-lg text-amber-200">El grupo</h2>
          <ul className="flex flex-wrap gap-2 md:flex-col">
            {estado.jugadores.map((j) => {
              const pj = estado.personajes.find((x) => x.jugadorId === j.id)?.personaje;
              const hoja = pj ? calcular(pj) : null;
              return (
                <li key={j.id} className="min-w-52 flex-1 rounded-lg bg-stone-900 px-3 py-2 md:flex-none">
                  <div className="flex items-center gap-2">
                    <Retrato nombre={pj?.nombre ?? j.nombre} color={j.color} tam="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`h-2 w-2 shrink-0 rounded-full ${j.conectado ? 'bg-green-400' : 'bg-stone-600'}`}
                          title={j.conectado ? 'conectado' : 'desconectado'}
                        />
                        <span className="truncate font-semibold" style={{ color: j.color }}>
                          {pj?.nombre ?? j.nombre}
                        </span>
                      </div>
                      <div className="truncate text-xs text-stone-400">
                        {pj ? `${clasePorId.get(pj.clase)?.nombre} ${pj.nivel} · ` : ''}
                        {j.nombre}
                        {j.anfitrion ? ' · anfitrión' : ''}
                        {j.id === estado.yo ? ' (tú)' : ''}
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
                      {!!pj.estado?.condiciones.length && <div className="mt-1 text-xs text-red-300">{pj.estado.condiciones.join(', ')}</div>}
                    </div>
                  )}
                  {!pj && <div className="mt-1 text-xs italic text-stone-500">Sin personaje todavía</div>}
                </li>
              );
            })}
          </ul>
          {enlace && (
            <div className="mt-4 space-y-2 text-sm">
              <p className="text-stone-300">Invita a tus amigos con este enlace:</p>
              <input readOnly value={enlace} className="w-full rounded bg-stone-900 px-2 py-1 text-stone-300" onFocus={(e) => e.target.select()} aria-label="Enlace de invitación" />
              <Boton
                variante="secundario"
                className="w-full text-sm"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(enlace);
                    setCopiado(true);
                    setTimeout(() => setCopiado(false), 2000);
                  } catch {
                    /* el usuario puede copiar a mano */
                  }
                }}
              >
                {copiado ? '¡Copiado!' : 'Copiar enlace'}
              </Boton>
            </div>
          )}
        </aside>

        <section className="flex min-h-0 flex-1 flex-col" aria-label="Mesa">
          {!miPersonaje && (
            <div className="m-3 rounded-lg border border-amber-700 bg-amber-950/40 p-3 text-sm">
              Aún no tienes personaje.{' '}
              <button className="font-semibold text-amber-300 underline" onClick={() => setPestana('hoja')}>
                Crea uno o elige uno listo
              </button>
              .
            </div>
          )}
          <Chat mensajes={estado.mensajes} jugadores={estado.jugadores} nuevosDesde={nuevosDesde.current ?? 0} />
          <form onSubmit={enviar} className="flex gap-2 border-t border-stone-800 p-3">
            <label htmlFor="que-haces" className="sr-only">¿Qué haces?</label>
            <input
              id="que-haces"
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              maxLength={1000}
              placeholder="¿Qué haces?"
              className="flex-1 rounded-lg border border-stone-600 bg-stone-900 px-3 py-2"
            />
            <Boton type="submit" disabled={!texto.trim()}>Enviar</Boton>
          </form>
          {errorChat && <p role="alert" className="px-3 pb-2 text-sm text-red-300">{errorChat}</p>}
        </section>

        <aside className="flex min-h-0 flex-col border-t border-stone-800 md:w-96 md:border-t-0 md:border-l" aria-label="Panel personal">
          <div role="tablist" className="flex border-b border-stone-800">
            {(
              [
                ['hoja', 'Mi hoja'],
                ['dados', 'Dados'],
              ] as const
            ).map(([id, t]) => (
              <button
                key={id}
                role="tab"
                aria-selected={pestana === id}
                onClick={() => setPestana(id)}
                className={`flex-1 px-3 py-2 font-serif ${pestana === id ? 'border-b-2 border-amber-400 text-amber-200' : 'text-stone-400 hover:text-stone-200'}`}
              >
                {t}
              </button>
            ))}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-4">
            {pestana === 'hoja' ? <MiPersonaje campanaId={campanaId} personaje={miPersonaje} /> : <Dados tirar={tirar} />}
          </div>
        </aside>
      </div>
    </div>
  );
}
