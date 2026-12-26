import { useEffect, useState } from 'react';
import { Mail } from 'lucide-react';
import { api, navegar, recordarCampana } from '../api';
import { Pantalla } from '../components/Portada';
import { AvisoError, Boton, Cargando, Tarjeta } from '../ui';
import { FormEntrar } from './FormEntrar';

export function Unirse({ token }: { token: string }) {
  const [campana, setCampana] = useState<{ id: string; nombre: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<{ id: string; nombre: string }>(`/api/invitacion/${token}`)
      .then(setCampana)
      .catch((e) => setError(e.message));
  }, [token]);

  return (
    <Pantalla lugar="El camino">
      <AvisoError texto={error} />
      {error && (
        <Tarjeta>
          <p className="mb-3 text-tinta-2">Puede que el enlace sea de una partida que ya se borró. Pídele al anfitrión uno nuevo, o busca su mesa en el inicio.</p>
          <Boton className="w-full" onClick={() => navegar('/')}>
            Ir al inicio
          </Boton>
        </Tarjeta>
      )}
      {!campana && !error && <Cargando texto="Abriendo la invitación…" />}
      {campana && (
        <Tarjeta titulo={`Te invitan a «${campana.nombre}»`} Icono={Mail} familia="bosque">
          <FormEntrar
            campanaId={campana.id}
            invitacion={token}
            texto="Elige tu nombre y un PIN. Si ya habías entrado antes, usa el mismo nombre y PIN."
            alEntrar={() => {
              recordarCampana(campana);
              navegar(`/c/${campana.id}`);
            }}
          />
        </Tarjeta>
      )}
    </Pantalla>
  );
}
