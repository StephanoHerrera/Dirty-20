import { useState, type FormEvent } from 'react';
import { DoorOpen, KeyRound } from 'lucide-react';
import { api } from '../api';
import { Pantalla } from '../components/Portada';
import { AvisoError, Boton, Campo, Tarjeta } from '../ui';

export function Acceso({ alEntrar }: { alEntrar: () => void }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setEnviando(true);
    setError(null);
    try {
      await api('/api/acceso', { password });
      alEntrar();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Pantalla lugar="El castillo">
      <Tarjeta titulo="Mesa privada" Icono={KeyRound} familia="oro">
        <form onSubmit={enviar} className="space-y-4">
          <p className="text-tinta-2">Pide la contraseña a quien organiza la partida.</p>
          <Campo etiqueta="Contraseña del sitio" type="password" autoFocus autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          <AvisoError texto={error} />
          <Boton type="submit" tam="grande" disabled={!password || enviando} className="w-full">
            <DoorOpen /> Entrar
          </Boton>
        </form>
      </Tarjeta>
    </Pantalla>
  );
}
