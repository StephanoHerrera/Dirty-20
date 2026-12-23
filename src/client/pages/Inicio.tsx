import { useEffect, useState, type FormEvent } from 'react';
import { api, local, navegar, recordarCampana, type CampanaReciente } from '../api';
import { NOMBRE_TONO, TONOS, type Tono } from '../../shared/juego';
import { AvisoError, Boton, Campo, Pantalla, Tarjeta } from '../ui';

interface AventuraResumen {
  id: string;
  titulo: string;
  sinopsis: string;
  duracion: string;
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
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const recientes = local.leer<CampanaReciente[]>('campanas', []);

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
      const cuerpo = modo === 'rapida' ? { nombre: 'Partida rápida', jugador, pin, rapida: true } : { nombre, jugador, pin, aventura: aventura || undefined, tono };
      const c = await api<{ id: string; nombre: string }>('/api/campanas', cuerpo);
      recordarCampana(c);
      navegar(`/c/${c.id}`);
    } catch (err) {
      setError((err as Error).message);
      setEnviando(false);
    }
  }

  const listo = jugador.trim() && pin.length >= 4 && (modo === 'rapida' || nombre.trim());

  return (
    <Pantalla>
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
              Aventura y personajes ya asignados: escribe tu nombre y un PIN, comparte el enlace con tus amigos y a jugar en menos de 2 minutos.
            </p>
          ) : (
            <>
              <p className="text-stone-300">Tú serás el anfitrión: recibirás un enlace para invitar a tus amigos.</p>
              <Campo etiqueta="Nombre de la campaña" placeholder="La cripta del pantano" value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={60} />
              <fieldset className="space-y-2">
                <legend className="mb-1 text-sm font-medium text-stone-300">Aventura</legend>
                {aventuras.map((a) => (
                  <label key={a.id} className={`block cursor-pointer rounded-lg border p-3 ${aventura === a.id ? 'border-amber-400' : 'border-stone-700'}`}>
                    <input type="radio" name="aventura" className="mr-2 accent-amber-400" checked={aventura === a.id} onChange={() => setAventura(a.id)} />
                    <strong>{a.titulo}</strong> <span className="text-xs text-stone-400">({a.duracion})</span>
                    <span className="mt-1 block text-sm text-stone-300">{a.sinopsis}</span>
                  </label>
                ))}
              </fieldset>
              <fieldset>
                <legend className="mb-1 text-sm font-medium text-stone-300">Tono del DM</legend>
                <div className="grid grid-cols-3 gap-2">
                  {TONOS.map((t) => (
                    <label key={t} className={`cursor-pointer rounded-lg border p-2 text-center text-sm ${tono === t ? 'border-amber-400 text-amber-100' : 'border-stone-700'}`}>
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
          <AvisoError texto={error} />
          <Boton type="submit" disabled={enviando || !listo} className="w-full">
            {modo === 'rapida' ? '⚡ Crear y jugar' : 'Crear campaña'}
          </Boton>
        </form>
      </Tarjeta>
    </Pantalla>
  );
}
