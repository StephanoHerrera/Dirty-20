import { useRef, useState } from 'react';
import { CLASES, NOMBRE_CAR, RAZAS, TRASFONDOS, clasePorId, razaPorId, type Car } from '../../shared/contenido';
import { Personaje, calcular, conSigno } from '../../shared/personaje';
import { navegar } from '../api';
import { borrarPersonaje, descargarPersonaje, guardarPersonaje, misPersonajes, type PersonajeGuardado } from '../biblioteca';
import { generarNombre, personajeCon } from '../generadores';
import { Hoja, Retrato } from '../components/Hoja';
import { AvisoError, Boton } from '../ui';

/* ---------- Creación rápida: tres preguntas y listo ---------- */

/** Formas de jugar, en palabras de quien nunca ha jugado. Cada una lleva a las clases que encajan (la primera, la más fácil). */
export const ESTILOS = [
  { id: 'frente', icono: '⚔️', titulo: 'Pelear de frente', texto: 'Armadura, armas grandes y aguantar golpes por el grupo.', clases: ['guerrero', 'barbaro', 'paladin'] },
  { id: 'sigilo', icono: '🗡️', titulo: 'Sigilo y astucia', texto: 'Moverte sin que te vean, abrir cerraduras y golpear por sorpresa.', clases: ['picaro', 'monje'] },
  { id: 'lejos', icono: '🏹', titulo: 'Atacar desde lejos', texto: 'Arco en mano, rastrear y cazar.', clases: ['explorador'] },
  { id: 'magia', icono: '🔥', titulo: 'Lanzar magia', texto: 'Bolas de fuego, rayos y hechizos sorprendentes.', clases: ['brujo', 'hechicero', 'mago'] },
  { id: 'curar', icono: '💚', titulo: 'Curar y proteger', texto: 'Sanar heridas, bendecir al grupo y castigar a los malos.', clases: ['clerigo', 'druida'] },
  { id: 'hablar', icono: '🎭', titulo: 'Hablar y engañar', texto: 'Convencer, mentir con gracia, cantar y animar al grupo.', clases: ['bardo'] },
  { id: 'inventos', icono: '🔧', titulo: 'Inventos y artilugios', texto: 'Engranes, pociones raras y un poco de magia de taller.', clases: ['inventor'] },
] as const;

const DIFICULTAD = { facil: '🟢 Fácil', media: '🟡 Media', avanzada: '🔴 Avanzada' } as const;

/** Las razas que mejor le van a una clase: las que suben su característica principal. */
export function razasRecomendadas(claseId: string): string[] {
  const clase = clasePorId.get(claseId);
  if (!clase) return [];
  const [a, b] = clase.prioridad;
  const puntos = (id: string) => {
    const r = razaPorId.get(id)!;
    const bonos: Partial<Record<Car, number>> = { ...r.bonos, ...(r.subrazas?.[0]?.bonos ?? {}) };
    return (bonos[a] ?? 0) * 2 + (bonos[b] ?? 0) + (r.bonosElegibles && !r.bonosElegibles.excluye.includes(a) ? 1 : 0);
  };
  return [...RAZAS].sort((x, y) => puntos(y.id) - puntos(x.id)).slice(0, 2).map((r) => r.id);
}

const PASOS = ['Cómo juegas', 'Quién eres', 'Tu nombre', '¡Listo!'];

function Consejo({ children }: { children: React.ReactNode }) {
  return <p className="rounded-xl border border-sky-800/70 bg-sky-950/30 px-3 py-2 text-sm text-sky-100">💡 {children}</p>;
}

function Opcion({ elegida, onClick, children }: { elegida: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={elegida}
      className={`w-full rounded-xl border p-3 text-left transition-colors ${elegida ? 'border-amber-400 bg-amber-950/40' : 'border-stone-700 bg-stone-900 hover:border-stone-500'}`}
    >
      {children}
    </button>
  );
}

/** Tutorial de creación rápida: tres preguntas en lenguaje sencillo y el resto se decide solo. */
export function CreacionRapida({ salir }: { salir: () => void }) {
  const [paso, setPaso] = useState(0);
  const [estilo, setEstilo] = useState<string | null>(null);
  const [clase, setClase] = useState<string | null>(null);
  const [raza, setRaza] = useState<string | null>(null);
  const [trasfondo, setTrasfondo] = useState<string | null>(null);
  const [nombre, setNombre] = useState('');
  const [borrador, setBorrador] = useState<Personaje | null>(null);
  const [verHoja, setVerHoja] = useState(false);

  const est = ESTILOS.find((e) => e.id === estilo);
  const recomendadas = clase ? razasRecomendadas(clase) : [];
  const razaFinal = raza === 'azar' ? undefined : (raza ?? undefined);

  function armar() {
    const p = personajeCon({ clase: clase ?? undefined, raza: razaFinal, trasfondo: trasfondo ?? undefined, nombre });
    setBorrador(p);
    setNombre(p.nombre);
    setPaso(3);
  }

  const puedeSeguir = paso === 0 ? !!clase : paso === 1 ? !!raza : true;

  return (
    <div className="space-y-5">
      <ol className="flex gap-1" aria-label="Pasos">
        {PASOS.map((p, i) => (
          <li key={p} className={`flex-1 rounded-full py-1 text-center text-xs ${i === paso ? 'bg-amber-400 font-semibold text-stone-950' : i < paso ? 'bg-amber-900/60 text-amber-100' : 'bg-stone-800 text-stone-400'}`}>
            {i + 1}. {p}
          </li>
        ))}
      </ol>

      {paso === 0 && (
        <section className="space-y-3">
          <h2 className="font-serif text-2xl text-amber-200">¿Cómo te gustaría jugar?</h2>
          <Consejo>No hay respuesta incorrecta. Elige lo que te suene más divertido; esto decide tu <strong>clase</strong> (tu oficio de aventurero).</Consejo>
          <div className="grid gap-2 sm:grid-cols-2">
            {ESTILOS.map((e) => (
              <Opcion
                key={e.id}
                elegida={estilo === e.id}
                onClick={() => {
                  setEstilo(e.id);
                  setClase(e.clases[0]);
                  setRaza(null);
                }}
              >
                <span className="flex items-start gap-3">
                  <span className="text-3xl" aria-hidden>
                    {e.icono}
                  </span>
                  <span>
                    <strong className="block">{e.titulo}</strong>
                    <span className="text-sm text-stone-300">{e.texto}</span>
                  </span>
                </span>
              </Opcion>
            ))}
          </div>
          {est && est.clases.length > 1 && (
            <div className="space-y-2 rounded-xl border border-stone-700 p-3">
              <p className="text-sm text-stone-300">Para «{est.titulo.toLowerCase()}» hay {est.clases.length} opciones. Si es tu primera vez, quédate con la marcada:</p>
              {est.clases.map((id) => {
                const c = clasePorId.get(id)!;
                return (
                  <Opcion key={id} elegida={clase === id} onClick={() => setClase(id)}>
                    <strong>{c.nombre}</strong> <span className="text-xs">{DIFICULTAD[c.dificultad]}</span>
                    <span className="block text-sm text-stone-300">{c.resumen}</span>
                  </Opcion>
                );
              })}
            </div>
          )}
        </section>
      )}

      {paso === 1 && clase && (
        <section className="space-y-3">
          <h2 className="font-serif text-2xl text-amber-200">¿Qué tipo de ser eres?</h2>
          <Consejo>
            Es tu <strong>raza</strong>: tu pueblo de origen. Las marcadas con ⭐ le dan un empujón a tu {clasePorId.get(clase)!.nombre.toLowerCase()} (suben su característica más importante:{' '}
            {NOMBRE_CAR[clasePorId.get(clase)!.prioridad[0]]}), pero cualquiera sirve.
          </Consejo>
          <div className="grid gap-2 sm:grid-cols-2">
            {[...RAZAS]
              .sort((a, b) => Number(recomendadas.includes(b.id)) - Number(recomendadas.includes(a.id)))
              .map((r) => (
                <Opcion key={r.id} elegida={raza === r.id} onClick={() => setRaza(r.id)}>
                  <strong>
                    {recomendadas.includes(r.id) ? '⭐ ' : ''}
                    {r.nombre}
                  </strong>
                  <span className="block text-sm text-stone-300">{r.resumen}</span>
                </Opcion>
              ))}
            <Opcion elegida={raza === 'azar'} onClick={() => setRaza('azar')}>
              <strong>🎲 Me da igual</strong>
              <span className="block text-sm text-stone-300">Que lo decidan los dados.</span>
            </Opcion>
          </div>
        </section>
      )}

      {paso === 2 && (
        <section className="space-y-3">
          <h2 className="font-serif text-2xl text-amber-200">¿Cómo te llamas y de dónde vienes?</h2>
          <label className="block">
            <span className="mb-1 block text-sm text-stone-300">Nombre de tu personaje (déjalo vacío y te inventamos uno)</span>
            <span className="flex gap-2">
              <input
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                maxLength={40}
                placeholder="Ej.: Breña Altamira"
                className="h-11 min-w-0 flex-1 rounded-xl border border-stone-600 bg-stone-950/60 focus:border-amber-400 px-3"
              />
              <Boton type="button" variante="secundario" onClick={() => setNombre(generarNombre(razaFinal ?? 'humano'))} aria-label="Inventar un nombre">
                🎲
              </Boton>
            </span>
          </label>
          <Consejo>Tu <strong>trasfondo</strong> es lo que hacías antes de ser aventurero. Te da habilidades y un poco de equipo. Es opcional.</Consejo>
          <div className="grid gap-2 sm:grid-cols-2">
            {TRASFONDOS.map((t) => (
              <Opcion key={t.id} elegida={trasfondo === t.id} onClick={() => setTrasfondo(trasfondo === t.id ? null : t.id)}>
                <strong>{t.nombre}</strong>
                <span className="block text-sm text-stone-300">{t.resumen}</span>
              </Opcion>
            ))}
          </div>
        </section>
      )}

      {paso === 3 && borrador && <Resultado p={borrador} cambiarNombre={(n) => setBorrador({ ...borrador, nombre: n })} verHoja={verHoja} setVerHoja={setVerHoja} />}

      <div className="sticky bottom-0 flex items-center gap-2 border-t border-stone-800 bg-stone-950/95 py-3">
        <Boton variante="secundario" onClick={() => (paso === 0 ? salir() : setPaso(paso - 1))}>
          ← {paso === 0 ? 'Cancelar' : 'Atrás'}
        </Boton>
        {paso < 2 && (
          <Boton disabled={!puedeSeguir} onClick={() => setPaso(paso + 1)}>
            Siguiente →
          </Boton>
        )}
        {paso === 2 && <Boton onClick={armar}>✨ Crear mi personaje</Boton>}
        {paso === 3 && borrador && (
          <>
            <Boton
              className="flex-1"
              disabled={!borrador.nombre.trim()}
              onClick={() => {
                guardarPersonaje(borrador);
                salir();
              }}
            >
              💾 Guardar personaje
            </Boton>
          </>
        )}
      </div>
    </div>
  );
}

function Resultado({ p, cambiarNombre, verHoja, setVerHoja }: { p: Personaje; cambiarNombre: (n: string) => void; verHoja: boolean; setVerHoja: (v: boolean) => void }) {
  const h = calcular(p);
  const clase = clasePorId.get(p.clase)!;
  const raza = razaPorId.get(p.raza)!;
  const principal = clase.prioridad[0];
  return (
    <section className="space-y-3">
      <h2 className="font-serif text-2xl text-amber-200">¡Listo! Te presento a…</h2>
      <div className="flex items-center gap-3 rounded-xl border border-amber-500/60 bg-amber-950/30 p-3">
        <Retrato nombre={p.nombre} tam="lg" color="#fbbf24" />
        <div className="min-w-0 flex-1">
          <input
            value={p.nombre}
            onChange={(e) => cambiarNombre(e.target.value)}
            maxLength={40}
            aria-label="Nombre"
            className="w-full rounded border border-transparent bg-transparent font-serif text-2xl text-amber-100 hover:border-stone-600 focus:border-amber-400"
          />
          <p className="text-sm text-stone-300">
            {raza.nombre} · {clase.nombre} nivel 1
          </p>
        </div>
      </div>
      <ul className="grid grid-cols-3 gap-2 text-center text-sm">
        <li className="rounded-xl bg-stone-900 p-2">
          <span className="block text-2xl font-bold">❤️ {h.pvMax}</span>Puntos de golpe
        </li>
        <li className="rounded-xl bg-stone-900 p-2">
          <span className="block text-2xl font-bold">🛡️ {h.ca}</span>Defensa (CA)
        </li>
        <li className="rounded-xl bg-stone-900 p-2">
          <span className="block text-2xl font-bold">💪 {conSigno(h.mods[principal])}</span>
          {NOMBRE_CAR[principal]}
        </li>
      </ul>
      <div className="space-y-1 rounded-xl border border-stone-700 p-3">
        <h3 className="font-serif text-lg text-amber-200">Cómo se juega</h3>
        <p className="text-stone-200">{clase.comoSeJuega}</p>
        {h.ataques[0] && (
          <p className="text-sm text-stone-300">
            ⚔️ Tu ataque principal: <strong>{h.ataques[0].nombre}</strong> ({conSigno(h.ataques[0].bono)} para pegar, {h.ataques[0].dano} de daño).
          </p>
        )}
        {h.magia && <p className="text-sm text-stone-300">✨ Sabes magia: en la mesa la encuentras en la pestaña Conjuros.</p>}
      </div>
      <Consejo>
        Ya elegimos por ti sus características, habilidades, equipo y conjuros con lo que mejor le queda. ¿Quieres cambiar algo?{' '}
        <button type="button" className="font-semibold text-amber-300 underline" onClick={() => navegar('/personajes/nuevo', { importado: p })}>
          🛠️ Ajustar a detalle
        </button>
      </Consejo>
      <button type="button" className="text-sm text-amber-300 underline" onClick={() => setVerHoja(!verHoja)} aria-expanded={verHoja}>
        {verHoja ? 'Ocultar la hoja completa' : 'Ver la hoja completa'}
      </button>
      {verHoja && (
        <div className="rounded-2xl border border-stone-700 bg-stone-900/70 p-4">
          <Hoja p={p} compacta />
        </div>
      )}
    </section>
  );
}

/* ---------- La página ---------- */

export function MisPersonajes() {
  const [lista, setLista] = useState<PersonajeGuardado[]>(() => misPersonajes());
  const [rapida, setRapida] = useState(() => misPersonajes().length === 0);
  const [verId, setVerId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const archivo = useRef<HTMLInputElement>(null);
  const recargar = () => setLista(misPersonajes());

  async function importar(f: File) {
    setError(null);
    try {
      const r = Personaje.safeParse(JSON.parse(await f.text()));
      if (!r.success) throw new Error('Ese archivo no parece un personaje de Dirty 20');
      guardarPersonaje(r.data);
      recargar();
    } catch (e) {
      setError(e instanceof SyntaxError ? 'El archivo no es un JSON válido' : (e as Error).message);
    }
  }

  return (
    <main className="mx-auto max-w-3xl space-y-5 px-4 py-6">
      <header className="flex flex-wrap items-center gap-3">
        <button onClick={() => navegar('/')} className="text-stone-300 hover:text-stone-100">
          ← Inicio
        </button>
        <h1 className="flex-1 font-serif text-3xl text-amber-300">🧙 Mis personajes</h1>
      </header>

      {rapida ? (
        <section className="rounded-2xl border border-stone-700 bg-stone-900/80 p-4 sm:p-6">
          <CreacionRapida
            salir={() => {
              setRapida(false);
              recargar();
            }}
          />
        </section>
      ) : (
        <>
          <p className="text-stone-300">
            Crea a tus héroes aquí, con calma, y al entrar a una partida eliges con cuál jugar. Se guardan <strong>en este dispositivo</strong>; para llevarlos a otro, usa «Exportar» e «Importar».
          </p>
          <div className="grid gap-2 sm:grid-cols-3">
            <Boton className="py-3" onClick={() => setRapida(true)}>
              ✨ Creación rápida
              <span className="block text-xs font-normal">3 preguntas, 2 minutos</span>
            </Boton>
            <Boton variante="secundario" className="py-3" onClick={() => navegar('/personajes/nuevo')}>
              🛠️ Paso a paso
              <span className="block text-xs text-stone-400">Para elegir cada detalle</span>
            </Boton>
            <Boton variante="secundario" className="py-3" onClick={() => archivo.current?.click()}>
              📂 Importar JSON
              <span className="block text-xs text-stone-400">De otro dispositivo</span>
            </Boton>
            <input ref={archivo} type="file" accept="application/json,.json" className="hidden" onChange={(e) => e.target.files?.[0] && importar(e.target.files[0])} />
          </div>
          <AvisoError texto={error} />

          {lista.length === 0 ? (
            <p className="rounded-xl border border-dashed border-stone-700 p-6 text-center text-stone-400">Todavía no tienes personajes. Empieza con la creación rápida.</p>
          ) : (
            <ul className="space-y-2">
              {lista.map((g) => {
                const p = g.personaje;
                const abierto = verId === g.id;
                return (
                  <li key={g.id} className="rounded-xl border border-stone-700 bg-stone-900 p-3">
                    <div className="flex flex-wrap items-center gap-3">
                      <Retrato nombre={p.nombre} />
                      <div className="min-w-0 flex-1">
                        <strong className="block truncate">{p.nombre}</strong>
                        <span className="text-sm text-amber-200">
                          {razaPorId.get(p.raza)?.nombre} · {clasePorId.get(p.clase)?.nombre} {p.nivel}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <Boton variante="secundario" className="px-3 py-1 text-sm" onClick={() => setVerId(abierto ? null : g.id)} aria-expanded={abierto}>
                          {abierto ? 'Ocultar' : '📜 Ver hoja'}
                        </Boton>
                        <Boton variante="secundario" className="px-3 py-1 text-sm" onClick={() => navegar(`/personajes/${g.id}`)}>
                          ✏️ Editar
                        </Boton>
                        <Boton variante="secundario" className="px-3 py-1 text-sm" onClick={() => descargarPersonaje(p)}>
                          📤 Exportar
                        </Boton>
                        <Boton
                          variante="fantasma"
                          className="px-3 py-1 text-sm text-red-300"
                          onClick={() => {
                            if (!confirm(`¿Borrar a ${p.nombre} de este dispositivo? Las partidas donde ya juega no cambian.`)) return;
                            borrarPersonaje(g.id);
                            recargar();
                          }}
                        >
                          🗑️
                        </Boton>
                      </div>
                    </div>
                    {abierto && (
                      <div className="mt-3 border-t border-stone-800 pt-3">
                        <Hoja p={p} compacta />
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </main>
  );
}

/** Para las pruebas: las clases que cubren los estilos (todas deben estar). */
export const CLASES_DE_ESTILOS = ESTILOS.flatMap((e) => e.clases as readonly string[]);
export const TODAS_LAS_CLASES = CLASES.map((c) => c.id);
