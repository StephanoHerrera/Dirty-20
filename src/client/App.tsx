import { useEffect, useState } from 'react';
import { api } from './api';
import { Acceso } from './pages/Acceso';
import { Inicio } from './pages/Inicio';
import { Unirse } from './pages/Unirse';
import { Mesa } from './pages/Mesa';
import { Pantalla } from './ui';

function useRuta() {
  const [ruta, setRuta] = useState(location.pathname);
  useEffect(() => {
    const f = () => setRuta(location.pathname);
    addEventListener('popstate', f);
    return () => removeEventListener('popstate', f);
  }, []);
  return ruta;
}

export function App() {
  const ruta = useRuta();
  const [acceso, setAcceso] = useState<boolean | null>(null);

  useEffect(() => {
    api<{ acceso: boolean }>('/api/sesion')
      .then((r) => setAcceso(r.acceso))
      .catch(() => setAcceso(false));
  }, []);

  if (acceso === null) return <Pantalla><p className="text-center text-stone-400">Cargando…</p></Pantalla>;
  if (!acceso) return <Acceso alEntrar={() => setAcceso(true)} />;

  const unirse = ruta.match(/^\/unirse\/([\w-]+)$/);
  if (unirse) return <Unirse token={unirse[1]} />;
  const mesa = ruta.match(/^\/c\/([\w-]+)$/);
  if (mesa) return <Mesa key={mesa[1]} campanaId={mesa[1]} />;
  return <Inicio />;
}
