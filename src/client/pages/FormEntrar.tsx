import { useState, type FormEvent } from 'react';
import { DoorOpen } from 'lucide-react';
import { api } from '../api';
import { AvisoError, Boton, Campo } from '../ui';
import { ElegirHeroe, heroeElegido, heroePorDefecto } from '../components/ElegirHeroe';

export function FormEntrar({
  campanaId,
  invitacion,
  texto,
  alEntrar,
}: {
  campanaId: string;
  invitacion?: string;
  texto: string;
  alEntrar: () => void;
}) {
  const [nombre, setNombre] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [heroe, setHeroe] = useState<string | null>(heroePorDefecto);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setEnviando(true);
    setError(null);
    try {
      // Si ya jugabas en esta mesa, te quedas con tu personaje de siempre: el elegido solo cuenta si no tenías.
      await api(`/api/campanas/${campanaId}/entrar`, { nombre, pin, invitacion, personaje: heroeElegido(heroe) });
      alEntrar();
    } catch (err) {
      setError((err as Error).message);
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={enviar} className="space-y-4">
      <p className="text-tinta-2">{texto}</p>
      <Campo etiqueta="Tu nombre" autoComplete="nickname" value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={24} />
      <Campo
        etiqueta="Tu PIN"
        ayuda="De 4 a 8 números."
        inputMode="numeric"
        type="password"
        value={pin}
        onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 8))}
      />
      <ElegirHeroe valor={heroe} cambiar={setHeroe} otraOpcion="Elegir o crear uno en la mesa" />
      <AvisoError texto={error} />
      <Boton type="submit" tam="grande" disabled={enviando || !nombre || pin.length < 4} className="w-full">
        <DoorOpen /> Entrar a la mesa
      </Boton>
    </form>
  );
}
