import { useState, type FormEvent } from 'react';
import { api, local, navegar, recordarCampana, type CampanaReciente } from '../api';
import { AvisoError, Boton, Campo, Pantalla, Tarjeta } from '../ui';

export function Inicio() {
  const [nombre, setNombre] = useState('');
  const [jugador, setJugador] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const recientes = local.leer<CampanaReciente[]>('campanas', []);

  async function crear(e: FormEvent) {
    e.preventDefault();
    setEnviando(true);
    setError(null);
    try {
      const c = await api<{ id: string; nombre: string }>('/api/campanas', { nombre, jugador, pin });
      recordarCampana(c);
      navegar(`/c/${c.id}`);
    } catch (err) {
      setError((err as Error).message);
      setEnviando(false);
    }
  }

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

      <Tarjeta titulo="Nueva campaña">
        <form onSubmit={crear} className="space-y-4">
          <p className="text-stone-300">
            Tú serás el anfitrión: recibirás un enlace para invitar a tus amigos.
          </p>
          <Campo etiqueta="Nombre de la campaña" placeholder="La cripta del pantano" value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={60} />
          <Campo etiqueta="Tu nombre" value={jugador} onChange={(e) => setJugador(e.target.value)} maxLength={24} />
          <Campo
            etiqueta="Tu PIN"
            ayuda="De 4 a 8 números. Lo usarás para volver a entrar desde otro dispositivo."
            inputMode="numeric"
            type="password"
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 8))}
          />
          <AvisoError texto={error} />
          <Boton type="submit" disabled={enviando || !nombre || !jugador || pin.length < 4} className="w-full">
            Crear campaña
          </Boton>
        </form>
      </Tarjeta>
    </Pantalla>
  );
}
