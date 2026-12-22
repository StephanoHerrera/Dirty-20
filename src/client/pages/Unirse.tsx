import { useEffect, useState } from 'react';
import { api, navegar, recordarCampana } from '../api';
import { AvisoError, Pantalla, Tarjeta } from '../ui';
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
    <Pantalla>
      <AvisoError texto={error} />
      {campana && (
        <Tarjeta titulo={`Te invitan a «${campana.nombre}»`}>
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
