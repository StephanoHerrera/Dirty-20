import { useEffect, useRef, useState, type FormEvent } from 'react';
import { BookOpen, ChevronRight, Compass, Crown, DoorOpen, FileUp, Flame, Laugh, Moon, PenLine, ShieldHalf, Sparkles, Swords, Trash2, UserRound, Wrench, Zap } from 'lucide-react';
import { api, local, navegar, recordarCampana, type CampanaReciente } from '../api';
import { NOMBRE_TONO, TONOS, type Tono } from '../../shared/juego';
import { AvisoError, Boton, Campo, Tarjeta } from '../ui';
import { ambienteDe } from '../ambiente';
import { Paisaje } from '../components/Paisaje';
import { Pantalla } from '../components/Portada';
import type { Familia, Icono } from '../iconos';
import { ElegirHeroe, heroeElegido, heroePorDefecto } from '../components/ElegirHeroe';
import { misPersonajes } from '../biblioteca';

interface AventuraResumen {
  id: string;
  titulo: string;
  sinopsis: string;
  duracion: string;
}

interface MesaAbierta {
  nombre: string;
  invitacion: string;
  conectados: string[];
}

const TONO: Record<Tono, [string, Icono, Familia]> = {
  heroico: ['Clásica y emocionante', ShieldHalf, 'cielo'],
  comico: ['Absurda, con chistes', Laugh, 'oro'],
  oscuro: ['Misterio y tensión', Moon, 'violeta'],
};
const FUENTES = [
  ['prehecha', 'Lista para jugar', BookOpen, 'bosque'],
  ['sorpresa', 'Sorpresa', Sparkles, 'violeta'],
  ['bosquejo', 'La escribo yo', PenLine, 'brasa'],
] as const;
/** El paisaje de portada de cada aventura lista. */
const PORTADA: Record<string, string> = { molino: 'El molino', mascaras: 'La feria', torre: 'La torre' };

function CamposJugador({ jugador, setJugador, pin, setPin }: { jugador: string; setJugador: (v: string) => void; pin: string; setPin: (v: string) => void }) {
  return (
    <>
      <Campo etiqueta="Tu nombre" value={jugador} onChange={(e) => setJugador(e.target.value)} maxLength={24} />
      <Campo
        etiqueta="Tu PIN"
        ayuda="De 4 a 8 números. Lo usarás para volver a entrar desde otro dispositivo."
        inputMode="numeric"
        type="password"
        value={pin}
        onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 8))}
      />
    </>
  );
}

export function Inicio() {
  const [nombre, setNombre] = useState('');
  const [jugador, setJugador] = useState('');
  const [pin, setPin] = useState('');
  const [aventura, setAventura] = useState('');
  const [tono, setTono] = useState<Tono>('heroico');
  const [aventuras, setAventuras] = useState<AventuraResumen[]>([]);
  const [modo, setModo] = useState<'rapida' | 'nueva'>('rapida');
  const [fuente, setFuente] = useState<'prehecha' | 'sorpresa' | 'bosquejo'>('prehecha');
  const [idea, setIdea] = useState('');
  const [bosquejo, setBosquejo] = useState('');
  const archivo = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [recientes, setRecientes] = useState(() => local.leer<CampanaReciente[]>('campanas', []));
  const [mesas, setMesas] = useState<MesaAbierta[]>([]);
  const [enEstaPC, setEnEstaPC] = useState(false);
  const [borrando, setBorrando] = useState(false);
  const [heroe, setHeroe] = useState<string | null>(heroePorDefecto);
  const [cuantosHeroes] = useState(() => misPersonajes().length);

  useEffect(() => {
    api<{ local?: boolean }>('/api/sesion')
      .then((r) => setEnEstaPC(!!r.local))
      .catch(() => {});
    // «Tus campañas» olvida las partidas que ya no existen (por ejemplo, si el anfitrión las borró).
    const guardadas = local.leer<CampanaReciente[]>('campanas', []);
    Promise.all(
      guardadas.map((c) =>
        api(`/api/campanas/${c.id}`)
          .then(() => true)
          .catch((e: Error) => !/no existe/.test(e.message)),
      ),
    ).then((siguen) => {
      const vivas = guardadas.filter((_, i) => siguen[i]);
      if (vivas.length !== guardadas.length) {
        local.guardar('campanas', vivas);
        setRecientes(vivas);
      }
    });
  }, []);

  async function borrarTodo() {
    if (!confirm('¿Borrar TODAS las partidas? Se borran jugadores, chat, personajes e imágenes de todas las mesas, y se saca a quien esté jugando.\n\n(Queda un respaldo en la carpeta data/respaldos por si te arrepientes.)')) return;
    setBorrando(true);
    setError(null);
    try {
      const r = await api<{ borradas: number }>('/api/admin/borrar-todo', { confirmar: true });
      local.guardar('campanas', []);
      setRecientes([]);
      setMesas([]);
      alert(`Listo: se borraron ${r.borradas} partidas.`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBorrando(false);
    }
  }

  useEffect(() => {
    // Las mesas en juego se revisan seguido: si el anfitrión abre la suya, aparece sola.
    const revisar = () =>
      api<{ mesas: MesaAbierta[] }>('/api/mesas')
        .then((r) => setMesas(r.mesas))
        .catch(() => {});
    revisar();
    const t = setInterval(revisar, 5000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    api<{ aventuras: AventuraResumen[] }>('/api/aventuras')
      .then((r) => {
        setAventuras(r.aventuras);
        setAventura(r.aventuras[0]?.id ?? '');
      })
      .catch(() => {});
  }, []);

  async function crear(e: FormEvent) {
    e.preventDefault();
    setEnviando(true);
    setError(null);
    try {
      const cuerpo =
        modo === 'rapida'
          ? { nombre: 'Partida rápida', jugador, pin, rapida: true, personaje: heroeElegido(heroe) }
          : {
              personaje: heroeElegido(heroe),
              nombre,
              jugador,
              pin,
              tono,
              ...(fuente === 'prehecha' ? { aventura: aventura || undefined } : fuente === 'sorpresa' ? { idea } : { bosquejo }),
            };
      const c = await api<{ id: string; nombre: string }>('/api/campanas', cuerpo);
      recordarCampana(c);
      navegar(`/c/${c.id}`);
    } catch (err) {
      setError((err as Error).message);
      setEnviando(false);
    }
  }

  const fuenteLista = fuente === 'prehecha' || (fuente === 'sorpresa' ? idea.trim().length >= 10 : bosquejo.trim().length >= 30);
  const listo = jugador.trim() && pin.length >= 4 && (modo === 'rapida' || (nombre.trim() && fuenteLista));
  const usaIA = modo === 'nueva' && fuente !== 'prehecha';

  return (
    <Pantalla ancha lugar="El valle">
      <div className="grid grid-cols-1 items-start gap-5 md:grid-cols-2">
        <div className="contents md:block md:space-y-5">
          {mesas.length > 0 && (
            <Tarjeta titulo="Mesas en juego ahora" Icono={Flame} familia="rubi">
              <ul className="space-y-2.5">
                {mesas.map((m) => (
                  <li key={m.invitacion} className="aviso fam-oro flex items-center gap-3 p-3">
                    <div className="min-w-0 flex-1 leading-tight">
                      <strong className="titulo line-clamp-2 text-xl">{m.nombre}</strong>
                      <span className="text-sm font-semibold">Juegan: {m.conectados.join(', ')}</span>
                    </div>
                    <Boton onClick={() => navegar(`/unirse/${m.invitacion}`)}>
                      <DoorOpen /> Unirme
                    </Boton>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-sm text-tinta-3">¿Te invitaron? Elige la mesa de tus amigos.</p>
            </Tarjeta>
          )}
          {recientes.length > 0 && (
            <Tarjeta titulo="Seguir jugando" Icono={Swords} familia="cielo">
              <ul className="space-y-2.5">
                {recientes.map((c) => (
                  <li key={c.id}>
                    <button type="button" onClick={() => navegar(`/c/${c.id}`)} className="carta-tocable flex w-full items-center gap-3 px-4 py-3 font-extrabold">
                      <span className="min-w-0 flex-1 truncate">{c.nombre}</span>
                      <ChevronRight className="text-amb-2" />
                    </button>
                  </li>
                ))}
              </ul>
            </Tarjeta>
          )}
          <Tarjeta titulo="Mis personajes" Icono={UserRound} familia="violeta" className="order-last md:order-none">
            <p className="mb-3.5 text-tinta-2">
              {cuantosHeroes
                ? `Tienes ${cuantosHeroes} ${cuantosHeroes === 1 ? 'personaje guardado' : 'personajes guardados'} en este dispositivo. Al entrar a una partida eliges con cuál jugar.`
                : '¿Primera vez? Crea a tu héroe con calma: tres preguntas sencillas y listo. Luego lo usas en cualquier partida.'}
            </p>
            <Boton variante="familia" className="w-full" onClick={() => navegar('/personajes')}>
              {cuantosHeroes ? 'Ver y crear personajes' : 'Crear mi personaje'}
            </Boton>
          </Tarjeta>
          {enEstaPC && (
            <Tarjeta titulo="Solo en esta PC" Icono={Wrench} familia="piedra" className="order-last md:order-none">
              <p className="mb-3 text-[0.95rem] text-tinta-2">Esto solo aparece en la computadora donde está abierta la mesa; tus amigos no lo ven.</p>
              <Boton variante="secundario" className="w-full text-rubi" disabled={borrando} onClick={borrarTodo}>
                <Trash2 /> {borrando ? 'Borrando…' : 'Borrar todas las partidas'}
              </Boton>
            </Tarjeta>
          )}
        </div>

        <Tarjeta titulo="Empezar una partida" Icono={Crown} familia="oro">
          <form onSubmit={crear} className="space-y-5">
            <div role="tablist" className="grid grid-cols-2 gap-2.5">
              {(
                [
                  ['rapida', 'Partida rápida', 'En 2 minutos', Zap, 'oro'],
                  ['nueva', 'Nueva campaña', 'A su gusto', Compass, 'turquesa'],
                ] as const
              ).map(([id, t, nota, I, f]) => (
                <button key={id} type="button" role="tab" aria-selected={modo === id} aria-pressed={modo === id} onClick={() => setModo(id)} className={`carta-tocable fam-${f} flex flex-col items-center gap-1.5 px-2 py-3 text-center`}>
                  <span className="insignia size-11 rounded-2xl text-xl" aria-hidden>
                    <I />
                  </span>
                  <span className="leading-tight">
                    <strong className="block">{t}</strong>
                    <span className="text-sm text-tinta-3">{nota}</span>
                  </span>
                </button>
              ))}
            </div>
            {modo === 'rapida' ? (
              <p className="text-tinta-2">La aventura ya viene lista. Escribe tu nombre y un PIN, comparte el enlace con tus amigos y a jugar.</p>
            ) : (
              <div className="anim-subir space-y-5">
                <Campo etiqueta="Nombre de la campaña" placeholder="La cripta del pantano" value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={60} />
                <fieldset className="space-y-3">
                  <legend className="mb-1.5 text-sm font-bold text-tinta-2">Aventura</legend>
                  <div className="grid grid-cols-3 gap-2" role="radiogroup">
                    {FUENTES.map(([id, t, I, f]) => (
                      <button key={id} type="button" role="radio" aria-checked={fuente === id} onClick={() => setFuente(id)} className={`carta-tocable fam-${f} flex flex-col items-center gap-1 px-1.5 py-2.5 text-center text-sm leading-tight font-extrabold`}>
                        <I className="size-6!" style={{ color: 'var(--f)' }} aria-hidden /> {t}
                      </button>
                    ))}
                  </div>
                  {fuente === 'prehecha' &&
                    aventuras.map((a) => (
                      <label key={a.id} className="carta-tocable flex overflow-hidden">
                        <span className="relative w-24 flex-none sm:w-28" aria-hidden>
                          <Paisaje ambiente={ambienteDe({ escena: { lugar: PORTADA[a.id] ?? a.titulo, objetivo: '' }, combate: null })} quieto />
                        </span>
                        <span className="min-w-0 flex-1 p-3">
                          <span className="flex items-start gap-2">
                            <strong className="titulo flex-1 text-xl">{a.titulo}</strong>
                            <input type="radio" name="aventura" className="mt-1 size-5 flex-none" checked={aventura === a.id} onChange={() => setAventura(a.id)} />
                          </span>
                          <span className="block text-xs font-bold text-amb-tinta">{a.duracion}</span>
                          <span className="mt-1 block text-sm text-tinta-2">{a.sinopsis}</span>
                        </span>
                      </label>
                    ))}
                  {fuente === 'sorpresa' && (
                    <label className="block">
                      <span className="mb-1.5 block text-[0.95rem] text-tinta-2">Escriban una idea y la IA arma la aventura completa: escenas, personajes, pistas, combates y finales.</span>
                      <textarea value={idea} onChange={(e) => setIdea(e.target.value)} maxLength={500} rows={3} placeholder="Unos piratas fantasma roban la luna y la esconden en un faro…" className="campo" />
                    </label>
                  )}
                  {fuente === 'bosquejo' && (
                    <div className="space-y-2">
                      <p className="text-[0.95rem] text-tinta-2">
                        Pega tu bosquejo (o sube un archivo .txt, .md o .json). La IA lo ordena en escenas, personajes, pistas y combates <strong>respetando lo que escribiste</strong>. Si ya viene en el formato del juego, se usa tal cual.
                      </p>
                      <textarea value={bosquejo} onChange={(e) => setBosquejo(e.target.value)} maxLength={15000} rows={8} placeholder={'# El faro maldito\nEl farero esconde a su hija, que es una sirena…\nEscena 1: …'} className="campo" aria-label="Bosquejo de la aventura" />
                      <input
                        ref={archivo}
                        type="file"
                        accept=".txt,.md,.json,text/plain,text/markdown,application/json"
                        className="hidden"
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          if (!f) return;
                          if (f.size > 60_000) return setError('El archivo es muy grande (máximo 15 000 caracteres)');
                          setBosquejo((await f.text()).slice(0, 15000));
                        }}
                      />
                      <div className="flex items-center justify-between gap-2 text-sm text-tinta-3">
                        <Boton variante="secundario" tam="chico" onClick={() => archivo.current?.click()}>
                          <FileUp /> Subir archivo
                        </Boton>
                        <span className="tabular-nums">{bosquejo.length.toLocaleString('es-MX')} / 15 000</span>
                      </div>
                    </div>
                  )}
                </fieldset>
                <fieldset>
                  <legend className="mb-1.5 text-sm font-bold text-tinta-2">¿Cómo quieren que sea?</legend>
                  <div className="grid grid-cols-3 gap-2">
                    {TONOS.map((t) => {
                      const [ayuda, I, f] = TONO[t];
                      return (
                        <label key={t} className={`carta-tocable fam-${f} flex flex-col items-center gap-1 px-1.5 py-2.5 text-center`}>
                          <input type="radio" name="tono" className="sr-only" checked={tono === t} onChange={() => setTono(t)} />
                          <I className="size-6!" style={{ color: 'var(--f)' }} aria-hidden />
                          <strong className="leading-tight">{NOMBRE_TONO[t]}</strong>
                          <span className="text-xs leading-tight text-tinta-3">{ayuda}</span>
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
              </div>
            )}
            <div className="grid gap-4 border-t border-linea pt-4">
              <CamposJugador jugador={jugador} setJugador={setJugador} pin={pin} setPin={setPin} />
            </div>
            <ElegirHeroe valor={heroe} cambiar={setHeroe} otraOpcion={modo === 'rapida' ? 'Uno listo, al azar' : 'Elegir o crear uno en la mesa'} siNo={modo === 'rapida' ? 'te toca uno listo, al azar' : undefined} />
            <AvisoError texto={error} />
            <Boton type="submit" tam="grande" disabled={enviando || !listo} className={`w-full ${listo && !enviando ? 'destello' : ''}`}>
              {enviando && usaIA ? (
                'La IA está preparando la aventura… (puede tardar un minuto)'
              ) : (
                <>
                  <Swords /> {modo === 'rapida' ? 'Crear y jugar' : 'Crear campaña'}
                </>
              )}
            </Boton>
          </form>
        </Tarjeta>
      </div>
    </Pantalla>
  );
}
