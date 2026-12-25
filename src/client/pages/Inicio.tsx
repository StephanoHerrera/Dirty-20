import { useEffect, useRef, useState, type FormEvent } from 'react';
import { api, local, navegar, recordarCampana, type CampanaReciente } from '../api';
import { NOMBRE_TONO, TONOS, type Tono } from '../../shared/juego';
import { AvisoError, Boton, Campo, Pantalla, Tarjeta } from '../ui';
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

const AYUDA_TONO: Record<Tono, string> = {
  heroico: 'Aventura clásica y emocionante.',
  comico: 'Absurdo, chistes y PNJ exagerados.',
  oscuro: 'Misterio, tensión y decisiones difíciles.',
};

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
    <Pantalla>
      {mesas.length > 0 && (
        <Tarjeta titulo="🎲 Mesas en juego ahora">
          <ul className="space-y-2">
            {mesas.map((m) => (
              <li key={m.invitacion} className="flex items-center gap-3 rounded-xl border border-amber-400/60 p-3">
                <div className="min-w-0 flex-1">
                  <strong className="block truncate">{m.nombre}</strong>
                  <span className="text-sm text-stone-300">Juegan: {m.conectados.join(', ')}</span>
                </div>
                <Boton onClick={() => navegar(`/unirse/${m.invitacion}`)}>Unirme</Boton>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-sm text-stone-400">¿Te invitaron? Elige la mesa de tus amigos. Abajo puedes crear una nueva.</p>
        </Tarjeta>
      )}
      {recientes.length > 0 && (
        <Tarjeta titulo="Tus campañas">
          <ul className="space-y-2">
            {recientes.map((c) => (
              <li key={c.id}>
                <Boton variante="secundario" className="w-full text-left" onClick={() => navegar(`/c/${c.id}`)}>
                  {c.nombre}
                </Boton>
              </li>
            ))}
          </ul>
        </Tarjeta>
      )}

      <Tarjeta titulo="🧙 Mis personajes">
        <p className="mb-3 text-sm text-stone-300">
          {cuantosHeroes
            ? `Tienes ${cuantosHeroes} ${cuantosHeroes === 1 ? 'personaje guardado' : 'personajes guardados'} en este dispositivo. Al entrar a una partida eliges con cuál jugar.`
            : '¿Primera vez? Crea a tu héroe con calma: tres preguntas sencillas y listo. Luego lo usas en cualquier partida.'}
        </p>
        <Boton variante={cuantosHeroes ? 'secundario' : 'primario'} className="w-full" onClick={() => navegar('/personajes')}>
          {cuantosHeroes ? '🧙 Ver y crear personajes' : '✨ Crear mi personaje'}
        </Boton>
      </Tarjeta>

      <Tarjeta>
        <div role="tablist" className="mb-4 grid grid-cols-2 gap-2">
          <Boton role="tab" aria-selected={modo === 'rapida'} variante={modo === 'rapida' ? 'primario' : 'secundario'} onClick={() => setModo('rapida')}>
            ⚡ Partida rápida
          </Boton>
          <Boton role="tab" aria-selected={modo === 'nueva'} variante={modo === 'nueva' ? 'primario' : 'secundario'} onClick={() => setModo('nueva')}>
            Nueva campaña
          </Boton>
        </div>
        <form onSubmit={crear} className="space-y-4">
          {modo === 'rapida' ? (
            <p className="text-stone-300">
              Aventura lista para jugar: escribe tu nombre y un PIN, comparte el enlace con tus amigos y a jugar en menos de 2 minutos. Si no eliges personaje, te toca uno listo.
            </p>
          ) : (
            <>
              <p className="text-stone-300">Tú serás el anfitrión: recibirás un enlace para invitar a tus amigos.</p>
              <Campo etiqueta="Nombre de la campaña" placeholder="La cripta del pantano" value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={60} />
              <fieldset className="space-y-2">
                <legend className="mb-1 text-sm font-medium text-stone-300">Aventura</legend>
                <div className="grid grid-cols-3 gap-2" role="radiogroup">
                  {(
                    [
                      ['prehecha', '📚 Lista para jugar'],
                      ['sorpresa', '🎲 Aventura sorpresa'],
                      ['bosquejo', '✍️ Mi propia aventura'],
                    ] as const
                  ).map(([id, t]) => (
                    <Boton key={id} type="button" role="radio" aria-checked={fuente === id} variante={fuente === id ? 'primario' : 'secundario'} className="px-2 text-sm" onClick={() => setFuente(id)}>
                      {t}
                    </Boton>
                  ))}
                </div>
                {fuente === 'prehecha' &&
                  aventuras.map((a) => (
                    <label key={a.id} className={`block cursor-pointer rounded-xl border p-3 ${aventura === a.id ? 'border-amber-400' : 'border-stone-700'}`}>
                      <input type="radio" name="aventura" className="mr-2 accent-amber-400" checked={aventura === a.id} onChange={() => setAventura(a.id)} />
                      <strong>{a.titulo}</strong> <span className="text-xs text-stone-400">({a.duracion})</span>
                      <span className="mt-1 block text-sm text-stone-300">{a.sinopsis}</span>
                    </label>
                  ))}
                {fuente === 'sorpresa' && (
                  <label className="block">
                    <span className="mb-1 block text-sm text-stone-300">Escriban una idea y la IA arma la aventura completa (escenas, personajes, pistas, combates y finales).</span>
                    <textarea
                      value={idea}
                      onChange={(e) => setIdea(e.target.value)}
                      maxLength={500}
                      rows={3}
                      placeholder="Unos piratas fantasma roban la luna y la esconden en un faro…"
                      className="w-full rounded-xl border border-stone-600 bg-stone-950/60 focus:border-amber-400 px-3 py-2"
                    />
                  </label>
                )}
                {fuente === 'bosquejo' && (
                  <div className="space-y-2">
                    <p className="text-sm text-stone-300">
                      Pega tu bosquejo (o sube un archivo .txt, .md o .json). La IA lo ordena en escenas, personajes, pistas y combates <strong>respetando lo que escribiste</strong>. Si ya viene en el formato del juego, se usa tal cual.
                    </p>
                    <textarea
                      value={bosquejo}
                      onChange={(e) => setBosquejo(e.target.value)}
                      maxLength={15000}
                      rows={8}
                      placeholder={'# El faro maldito\nEl farero esconde a su hija, que es una sirena…\nEscena 1: …'}
                      className="w-full rounded-xl border border-stone-600 bg-stone-950/60 focus:border-amber-400 px-3 py-2 font-mono text-sm"
                      aria-label="Bosquejo de la aventura"
                    />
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
                    <div className="flex items-center justify-between gap-2 text-xs text-stone-400">
                      <Boton type="button" variante="secundario" className="py-1 text-sm" onClick={() => archivo.current?.click()}>
                        📄 Subir archivo
                      </Boton>
                      <span>{bosquejo.length.toLocaleString('es-MX')} / 15 000</span>
                    </div>
                  </div>
                )}
              </fieldset>
              <fieldset>
                <legend className="mb-1 text-sm font-medium text-stone-300">Tono del DM</legend>
                <div className="grid grid-cols-3 gap-2">
                  {TONOS.map((t) => (
                    <label key={t} className={`cursor-pointer rounded-xl border p-2 text-center text-sm ${tono === t ? 'border-amber-400 text-amber-100' : 'border-stone-700'}`}>
                      <input type="radio" name="tono" className="sr-only" checked={tono === t} onChange={() => setTono(t)} />
                      <strong className="block">{NOMBRE_TONO[t]}</strong>
                      <span className="text-xs text-stone-400">{AYUDA_TONO[t]}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            </>
          )}
          <CamposJugador jugador={jugador} setJugador={setJugador} pin={pin} setPin={setPin} />
          <ElegirHeroe valor={heroe} cambiar={setHeroe} otraOpcion={modo === 'rapida' ? 'Uno listo, al azar' : 'Elegir o crear uno en la mesa'} />
          <AvisoError texto={error} />
          <Boton type="submit" disabled={enviando || !listo} className="w-full">
            {enviando && usaIA ? '🪶 La IA está preparando la aventura… (puede tardar un minuto)' : modo === 'rapida' ? '⚡ Crear y jugar' : 'Crear campaña'}
          </Boton>
        </form>
      </Tarjeta>

      {enEstaPC && (
        <Tarjeta titulo="🛠️ Solo en esta PC">
          <p className="mb-3 text-sm text-stone-300">Esto solo aparece en la computadora donde está abierta la mesa; tus amigos no lo ven.</p>
          <Boton variante="secundario" className="w-full border-red-400/60 text-red-200" disabled={borrando} onClick={borrarTodo}>
            {borrando ? 'Borrando…' : '🗑️ Borrar todas las partidas'}
          </Boton>
        </Tarjeta>
      )}
    </Pantalla>
  );
}
