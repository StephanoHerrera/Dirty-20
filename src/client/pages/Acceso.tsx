import { useState, type FormEvent } from 'react';
import { api } from '../api';
import { AvisoError, Boton, Campo, Pantalla, Tarjeta } from '../ui';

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
    <Pantalla>
      <Tarjeta titulo="Mesa privada">
        <form onSubmit={enviar} className="space-y-4">
          <p className="text-stone-300">Pide la contraseña a quien organiza la partida.</p>
          <Campo etiqueta="Contraseña del sitio" type="password" autoFocus value={password} onChange={(e) => setPassword(e.target.value)} />
          <AvisoError texto={error} />
          <Boton type="submit" disabled={!password || enviando} className="w-full">
            Entrar
          </Boton>
        </form>
      </Tarjeta>
    </Pantalla>
  );
}
