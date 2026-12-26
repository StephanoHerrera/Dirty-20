import { useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, BowArrow, Check, ChevronLeft, ChevronRight, Dices, Download, Eye, Flame, FolderOpen, Heart, HeartPulse, Lightbulb, ListChecks, MessageCircle, PartyPopper, Pencil, Save, ScrollText, Shield, SlidersHorizontal, Sparkles, Star, Swords, Trash2, VenetianMask, Wrench, X } from 'lucide-react';
import { NOMBRE_CAR, RAZAS, TRASFONDOS, clasePorId, razaPorId, type Car } from '../../shared/contenido';
import { Personaje, calcular, conSigno } from '../../shared/personaje';
import { navegar } from '../api';
import { borrarPersonaje, descargarPersonaje, guardarPersonaje, misPersonajes, type PersonajeGuardado } from '../biblioteca';
import { generarNombre, personajeCon } from '../generadores';
import { COLOR_CLASE, ICONO_CLASE, ICONO_RAZA, type Familia, type Icono } from '../iconos';
import { Hoja, Retrato } from '../components/Hoja';
import { Logo, Escenografia } from '../components/Portada';
import { AvisoError, Boton, Ventana } from '../ui';
import { DIFICULTAD } from './asistente/comun';

/* ---------- Creación rápida: tres preguntas y listo ---------- */

/** Formas de jugar, en palabras de quien nunca ha jugado. Cada una lleva a las clases que encajan (la primera, la más fácil). */
export const ESTILOS: { id: string; Icono: Icono; familia: Familia; titulo: string; texto: string; clases: string[] }[] = [
  { id: 'frente', Icono: Swords, familia: 'cielo', titulo: 'Pelear de frente', texto: 'Armadura, armas grandes y aguantar golpes por el grupo.', clases: ['guerrero', 'barbaro', 'paladin'] },
  { id: 'sigilo', Icono: VenetianMask, familia: 'piedra', titulo: 'Sigilo y astucia', texto: 'Moverte sin que te vean, abrir cerraduras y golpear por sorpresa.', clases: ['picaro', 'monje'] },
  { id: 'lejos', Icono: BowArrow, familia: 'bosque', titulo: 'Atacar desde lejos', texto: 'Arco en mano, rastrear y cazar.', clases: ['explorador'] },
  { id: 'magia', Icono: Flame, familia: 'rubi', titulo: 'Lanzar magia', texto: 'Bolas de fuego, rayos y hechizos sorprendentes.', clases: ['brujo', 'hechicero', 'mago'] },
  { id: 'curar', Icono: HeartPulse, familia: 'turquesa', titulo: 'Curar y proteger', texto: 'Sanar heridas, bendecir al grupo y castigar a los malos.', clases: ['clerigo', 'druida'] },
  { id: 'hablar', Icono: MessageCircle, familia: 'rosa', titulo: 'Hablar y engañar', texto: 'Convencer, mentir con gracia, cantar y animar al grupo.', clases: ['bardo'] },
  { id: 'inventos', Icono: Wrench, familia: 'brasa', titulo: 'Inventos y artilugios', texto: 'Engranes, pociones raras y un poco de magia de taller.', clases: ['inventor'] },
];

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
const PAISAJES = ['La torre', 'El bosque', 'La aldea', 'Por comenzar'];

function Consejo({ children }: { children: ReactNode }) {
  return (
    <p className="aviso fam-oro flex items-start gap-2.5 px-3.5 py-2.5 text-[0.97rem] leading-snug font-medium">
      <Lightbulb className="mt-0.5 size-5! text-[#c98a12]" /> <span>{children}</span>
    </p>
  );
}

function Opcion({ elegida, onClick, Icono, familia = 'amb', titulo, texto, extra }: { elegida: boolean; onClick: () => void; Icono?: Icono; familia?: Familia; titulo: ReactNode; texto?: string; extra?: ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={elegida} className={`carta-tocable fam-${familia} relative flex w-full items-center gap-3 p-3`}>
      {Icono && (
        <span className="insignia size-12 rounded-2xl text-2xl" aria-hidden>
          <Icono />
        </span>
      )}
      <span className="min-w-0 flex-1 leading-snug">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <strong className="text-[1.05rem]">{titulo}</strong> {extra}
        </span>
        {texto && <span className="block text-[0.92rem] text-tinta-2">{texto}</span>}
      </span>
      {elegida && (
        <span className="anim-brotar absolute -top-2 -right-2 flex size-7 items-center justify-center rounded-full border-2 border-white bg-amb text-white" aria-hidden>
          <Check className="size-4! stroke-[4]" />
        </span>
      )}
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

  const est = ESTILOS.find((e) => e.id === estilo);
  const recomendadas = clase ? razasRecomendadas(clase) : [];
  const razaFinal = raza === 'azar' ? undefined : (raza ?? undefined);

  const ir = (n: number) => {
    setPaso(n);
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  function armar() {
    const p = personajeCon({ clase: clase ?? undefined, raza: razaFinal, trasfondo: trasfondo ?? undefined, nombre });
    setBorrador(p);
    setNombre(p.nombre);
    ir(3);
  }

  const puedeSeguir = paso === 0 ? !!clase : paso === 1 ? !!raza : true;

  return (
    <div className="flex min-h-full flex-col">
      <div className="relative flex-none">
        <Escenografia lugar={PAISAJES[paso]} alto="100%" />
        <div className="relative mx-auto max-w-3xl px-4 pt-4 pb-12 text-white">
          <button type="button" onClick={salir} className="redondo bg-white text-amb-tinta" aria-label="Salir">
            <X />
          </button>
          <h2 className="titulo mt-14 text-[2.3rem] font-bold [text-shadow:0_2px_0_var(--amb-hondo),0_3px_16px_var(--amb-hondo)] sm:text-5xl">{['¿Cómo te gustaría jugar?', '¿Qué tipo de ser eres?', '¿Cómo te llamas?', '¡Listo! Te presento a…'][paso]}</h2>
          <ol className="mt-3 flex gap-1.5" aria-label="Pasos">
            {PASOS.map((p, i) => (
              <li key={p} className={`h-2.5 flex-1 rounded-full transition-colors ${i <= paso ? 'bg-oro' : 'bg-white/45'}`} aria-current={i === paso ? 'step' : undefined}>
                <span className="sr-only">
                  {i + 1}. {p}
                </span>
              </li>
            ))}
          </ol>
        </div>
      </div>

      <div key={paso} className="anim-subir mx-auto w-full max-w-3xl flex-1 space-y-4 px-4 pb-6">
        {paso === 0 && (
          <>
            <Consejo>
              No hay respuesta incorrecta. Elige lo que te suene más divertido; esto decide tu <strong>clase</strong> (tu oficio de aventurero).
            </Consejo>
            <div className="grid gap-3 sm:grid-cols-2">
              {ESTILOS.map((e) => (
                <Opcion
                  key={e.id}
                  elegida={estilo === e.id}
                  Icono={e.Icono}
                  familia={e.familia}
                  titulo={e.titulo}
                  texto={e.texto}
                  onClick={() => {
                    setEstilo(e.id);
                    setClase(e.clases[0]);
                    setRaza(null);
                  }}
                />
              ))}
            </div>
            {est && est.clases.length > 1 && (
              <div key={est.id} className="anim-subir space-y-2.5">
                <p className="font-bold text-tinta-2">Para «{est.titulo.toLowerCase()}» hay {est.clases.length} clases. Si es tu primera vez, quédate con la marcada:</p>
                {est.clases.map((id) => {
                  const c = clasePorId.get(id)!;
                  const d = DIFICULTAD[c.dificultad];
                  return <Opcion key={id} elegida={clase === id} onClick={() => setClase(id)} Icono={ICONO_CLASE[id]} familia={COLOR_CLASE[id]} titulo={c.nombre} texto={c.resumen} extra={<span className={`pastilla fam-${d.familia}`}>{d.texto}</span>} />;
                })}
              </div>
            )}
          </>
        )}

        {paso === 1 && clase && (
          <>
            <Consejo>
              Es tu <strong>raza</strong>: tu pueblo de origen. Las recomendadas le dan un empujón a tu {clasePorId.get(clase)!.nombre.toLowerCase()} (suben su característica más importante: {NOMBRE_CAR[clasePorId.get(clase)!.prioridad[0]]}), pero cualquiera sirve.
            </Consejo>
            <div className="grid gap-3 sm:grid-cols-2">
              {[...RAZAS]
                .sort((a, b) => Number(recomendadas.includes(b.id)) - Number(recomendadas.includes(a.id)))
                .map((r) => (
                  <Opcion
                    key={r.id}
                    elegida={raza === r.id}
                    onClick={() => setRaza(r.id)}
                    Icono={ICONO_RAZA[r.id]?.[0]}
                    familia={ICONO_RAZA[r.id]?.[1]}
                    titulo={r.nombre}
                    texto={r.resumen}
                    extra={
                      recomendadas.includes(r.id) && (
                        <span className="pastilla fam-oro">
                          <Star className="size-3.5! fill-current" /> Recomendada
                        </span>
                      )
                    }
                  />
                ))}
              <Opcion elegida={raza === 'azar'} onClick={() => setRaza('azar')} Icono={Dices} familia="violeta" titulo="Me da igual" texto="Que lo decidan los dados." />
            </div>
          </>
        )}

        {paso === 2 && (
          <>
            <label className="block">
              <span className="mb-1.5 block font-bold text-tinta-2">Nombre de tu personaje (déjalo vacío y te inventamos uno)</span>
              <span className="flex gap-2">
                <input value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={40} placeholder="Ej.: Breña Altamira" className="campo min-w-0 flex-1 text-lg font-bold" />
                <Boton variante="secundario" onClick={() => setNombre(generarNombre(razaFinal ?? 'humano'))} aria-label="Inventar un nombre">
                  <Dices className="size-6! text-violeta" />
                </Boton>
              </span>
            </label>
            <h3 className="titulo lanza pt-2 text-[1.6rem] text-amb-tinta">¿De dónde vienes?</h3>
            <Consejo>
              Tu <strong>trasfondo</strong> es lo que hacías antes de ser aventurero. Te da habilidades y un poco de equipo. Es opcional.
            </Consejo>
            <div className="grid gap-3 sm:grid-cols-2">
              {TRASFONDOS.map((t) => (
                <Opcion key={t.id} elegida={trasfondo === t.id} onClick={() => setTrasfondo(trasfondo === t.id ? null : t.id)} titulo={t.nombre} texto={t.resumen} />
              ))}
            </div>
          </>
        )}

        {paso === 3 && borrador && <Resultado p={borrador} cambiarNombre={(n) => setBorrador({ ...borrador, nombre: n })} />}
      </div>

      <div className="sticky bottom-0 z-20 border-t-2 border-linea bg-white pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto flex max-w-3xl items-center gap-2.5 px-4 py-3">
          <Boton variante="secundario" onClick={() => (paso === 0 ? salir() : ir(paso - 1))}>
            {paso > 0 && <ChevronLeft />} {paso === 0 ? 'Cancelar' : 'Atrás'}
          </Boton>
          {paso < 2 && (
            <Boton className="flex-1" disabled={!puedeSeguir} onClick={() => ir(paso + 1)}>
              Siguiente <ChevronRight />
            </Boton>
          )}
          {paso === 2 && (
            <Boton className="destello flex-1" onClick={armar}>
              <Sparkles /> Crear mi personaje
            </Boton>
          )}
          {paso === 3 && borrador && (
            <Boton
              className="destello flex-1"
              disabled={!borrador.nombre.trim()}
              onClick={() => {
                guardarPersonaje(borrador);
                salir();
              }}
            >
              <Save /> Guardar personaje
            </Boton>
          )}
        </div>
      </div>
    </div>
  );
}

function Resultado({ p, cambiarNombre }: { p: Personaje; cambiarNombre: (n: string) => void }) {
  const [verHoja, setVerHoja] = useState(false);
  const h = calcular(p);
  const clase = clasePorId.get(p.clase)!;
  const raza = razaPorId.get(p.raza)!;
  const principal = clase.prioridad[0];
  const datos: [Icono, Familia, string | number, string][] = [
    [Heart, 'rubi', h.pvMax, 'Puntos de golpe'],
    [Shield, 'cielo', h.ca, 'Defensa (CA)'],
    [Star, 'oro', conSigno(h.mods[principal]), NOMBRE_CAR[principal]],
  ];
  return (
    <>
      <div className="carta anim-caer flex items-center gap-4 p-4">
        <Retrato nombre={p.nombre} tam="lg" color="#6d45bd" clase={p.clase} />
        <div className="min-w-0 flex-1">
          <input value={p.nombre} onChange={(e) => cambiarNombre(e.target.value)} maxLength={40} aria-label="Nombre" className="titulo w-full rounded-lg border-2 border-transparent bg-transparent text-[1.9rem]! outline-none hover:border-linea-2 focus:border-amb-2" />
          <p className="font-bold text-tinta-2">
            {raza.nombre} · {clase.nombre} nivel 1
          </p>
        </div>
      </div>
      <ul className="grid grid-cols-3 gap-2.5 text-center">
        {datos.map(([I, f, v, t]) => (
          <li key={t} className={`carta fam-${f} p-3`}>
            <I className="mx-auto size-7!" style={{ color: 'var(--f)' }} aria-hidden />
            <span className="titulo block text-[2rem] font-bold">{v}</span>
            <span className="block text-[0.82rem] leading-tight font-bold text-tinta-3">{t}</span>
          </li>
        ))}
      </ul>
      <div className="carta space-y-2.5 p-4">
        <h3 className="titulo text-2xl text-amb-tinta">Cómo se juega</h3>
        <p>{clase.comoSeJuega}</p>
        {h.ataques[0] && (
          <p className="flex items-start gap-2 text-tinta-2">
            <Swords className="mt-1 text-rubi" />
            <span>
              Tu ataque principal: <strong className="text-tinta">{h.ataques[0].nombre}</strong> ({conSigno(h.ataques[0].bono)} para pegar, {h.ataques[0].dano} de daño).
            </span>
          </p>
        )}
        {h.magia && (
          <p className="flex items-start gap-2 text-tinta-2">
            <Sparkles className="mt-1 text-violeta" /> Sabes magia: en la mesa la encuentras en «Magia».
          </p>
        )}
      </div>
      <Consejo>Ya elegimos por ti sus características, habilidades, equipo y conjuros con lo que mejor le queda.</Consejo>
      <div className="grid gap-2.5 sm:grid-cols-2">
        <Boton variante="secundario" onClick={() => setVerHoja(true)}>
          <ScrollText /> Ver la hoja completa
        </Boton>
        <Boton variante="secundario" onClick={() => navegar('/personajes/nuevo', { importado: p })}>
          <SlidersHorizontal /> Ajustar a detalle
        </Boton>
      </div>
      {verHoja && (
        <Ventana titulo={p.nombre} Icono={ScrollText} familia="cielo" cerrar={() => setVerHoja(false)}>
          <Hoja p={p} compacta />
        </Ventana>
      )}
    </>
  );
}

/* ---------- La página ---------- */

/** Una forma de crear personaje: renglón en el celular, tarjeta en pantallas anchas. */
function Camino({ Icono, color = '', titulo, nota, primario, onClick }: { Icono: Icono; color?: string; titulo: string; nota: string; primario?: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className={`boton ${primario ? 'boton-primario' : 'boton-secundario'} h-auto justify-start gap-3.5 rounded-3xl px-4 py-3 text-left sm:flex-col sm:justify-center sm:gap-1 sm:py-4 sm:text-center`}>
      <Icono className={`size-7! ${color}`} aria-hidden />
      <span className="leading-tight">
        <span className="block text-lg">{titulo}</span>
        <span className={`block text-sm font-bold ${primario ? 'opacity-80' : 'text-tinta-3'}`}>{nota}</span>
      </span>
    </button>
  );
}

export function MisPersonajes() {
  const [lista, setLista] = useState<PersonajeGuardado[]>(() => misPersonajes());
  const [rapida, setRapida] = useState(() => misPersonajes().length === 0);
  const [ver, setVer] = useState<PersonajeGuardado | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [recienCreado, setRecienCreado] = useState(false);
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

  if (rapida)
    return (
      <CreacionRapida
        salir={() => {
          const antes = lista.length;
          const ahora = misPersonajes();
          setLista(ahora);
          setRecienCreado(ahora.length > antes);
          setRapida(false);
          window.scrollTo(0, 0);
        }}
      />
    );

  return (
    <div className="relative min-h-full">
      <Escenografia lugar="Por comenzar" alto="clamp(240px, 34vh, 340px)" />
      <main className="relative mx-auto max-w-3xl space-y-5 px-4 pb-10">
        <header className="pt-4 pb-8 text-white">
          <button type="button" onClick={() => navegar('/')} className="boton boton-chico bg-white text-amb-tinta shadow-[0_3px_0_rgb(44_37_54/0.3)]">
            <ArrowLeft /> Inicio
          </button>
          <div className="mt-3 sm:mt-6">
            <Logo chico />
          </div>
          <h1 className="titulo mt-1 text-center text-4xl font-bold [text-shadow:0_2px_0_var(--amb-hondo),0_3px_16px_var(--amb-hondo)]">Mis personajes</h1>
        </header>

        {recienCreado && lista[0] && (
          <div className="aviso fam-bosque anim-caer flex items-center gap-3 p-3.5 font-bold">
            <span className="insignia size-10" aria-hidden>
              <PartyPopper />
            </span>
            <p className="min-w-0 flex-1 leading-snug">{lista[0].personaje.nombre} ya está en tu colección. Al entrar a una partida podrás elegirlo.</p>
            <Boton tam="chico" onClick={() => navegar('/')}>
              A jugar
            </Boton>
          </div>
        )}

        <AvisoError texto={error} />

        {lista.length > 0 && (
          <ul className="space-y-3">
            {lista.map((g) => {
              const p = g.personaje;
              const h = calcular(p);
              return (
                <li key={g.id} className={`carta fam-${COLOR_CLASE[p.clase] ?? 'amb'} overflow-hidden`}>
                  <button type="button" onClick={() => setVer(g)} className="flex w-full items-center gap-3.5 p-3.5 text-left transition-colors hover:bg-amb-claro">
                    <Retrato nombre={p.nombre} clase={p.clase} color="#6d45bd" tam="lg" />
                    <span className="min-w-0 flex-1 leading-snug">
                      <strong className="titulo block truncate text-2xl">{p.nombre}</strong>
                      <span className="block font-bold text-tinta-2">
                        {razaPorId.get(p.raza)?.nombre} · {clasePorId.get(p.clase)?.nombre} {p.nivel}
                      </span>
                      <span className="mt-1 flex gap-1.5">
                        <span className="pastilla fam-rubi">
                          <Heart className="size-3.5! fill-current" /> {h.pvMax}
                        </span>
                        <span className="pastilla fam-cielo">
                          <Shield className="size-3.5! fill-current" /> {h.ca}
                        </span>
                      </span>
                    </span>
                  </button>
                  <div className="flex border-t border-linea font-bold">
                    {(
                      [
                        [Eye, 'Ver', () => setVer(g), ''],
                        [Pencil, 'Editar', () => navegar(`/personajes/${g.id}`), ''],
                        [Download, 'Exportar', () => descargarPersonaje(p), ''],
                        [
                          Trash2,
                          'Borrar',
                          () => {
                            if (!confirm(`¿Borrar a ${p.nombre} de este dispositivo? Las partidas donde ya juega no cambian.`)) return;
                            borrarPersonaje(g.id);
                            recargar();
                          },
                          'text-rubi',
                        ],
                      ] as [Icono, string, () => void, string][]
                    ).map(([I, t, f, c]) => (
                      <button key={t} type="button" onClick={f} aria-label={`${t} ${p.nombre}`} className={`flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 border-r border-linea py-1.5 text-[0.82rem] last:border-r-0 hover:bg-amb-claro sm:flex-row sm:gap-1.5 sm:text-[0.92rem] ${c}`}>
                        <I /> {t}
                      </button>
                    ))}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {lista.length > 0 && <h2 className="titulo lanza pt-2 text-[1.6rem] text-amb-tinta">Crear otro</h2>}
        <div className="grid gap-3 sm:grid-cols-3">
          <Camino Icono={Sparkles} titulo="Creación rápida" nota="3 preguntas, 2 minutos" primario onClick={() => setRapida(true)} />
          <Camino Icono={ListChecks} color="text-turquesa" titulo="Paso a paso" nota="Eliges cada detalle" onClick={() => navegar('/personajes/nuevo')} />
          <Camino Icono={FolderOpen} color="text-brasa" titulo="Importar" nota="De otro dispositivo" onClick={() => archivo.current?.click()} />
          <input ref={archivo} type="file" accept="application/json,.json" className="hidden" onChange={(e) => e.target.files?.[0] && importar(e.target.files[0])} />
        </div>
        <p className="px-2 text-center text-[0.95rem] text-tinta-3">
          Se guardan <strong>en este dispositivo</strong>. Para llevarlos a otro, usa «Exportar» y allá «Importar».
        </p>
      </main>
      {ver && (
        <Ventana titulo={ver.personaje.nombre} Icono={ScrollText} familia="cielo" cerrar={() => setVer(null)}>
          <Hoja p={ver.personaje} color="#6d45bd" />
        </Ventana>
      )}
    </div>
  );
}

/** Para las pruebas: las clases que cubren los estilos (todas deben estar). */
export const CLASES_DE_ESTILOS = ESTILOS.flatMap((e) => e.clases);
