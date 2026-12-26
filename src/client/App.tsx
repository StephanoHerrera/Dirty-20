import { Suspense, lazy, useEffect, useState } from 'react';
import { api } from './api';
import { Acceso } from './pages/Acceso';
import { Inicio } from './pages/Inicio';
import { Unirse } from './pages/Unirse';
import { Mesa } from './pages/Mesa';
// Se cargan solo cuando se usan: menos datos al entrar desde un celular o una PC modesta.
const Asistente = lazy(() => import('./pages/asistente/Asistente').then((m) => ({ default: m.Asistente })));
const MisPersonajes = lazy(() => import('./pages/MisPersonajes').then((m) => ({ default: m.MisPersonajes })));
const Creditos = lazy(() => import('./pages/Creditos').then((m) => ({ default: m.Creditos })));
import { Pantalla } from './components/Portada';
import { Cargando } from './ui';

function useRuta() {
  const [ruta, setRuta] = useState(location.pathname);
  useEffect(() => {
    const f = () => {
      setRuta(location.pathname);
      window.scrollTo(0, 0);
    };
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

  const cargando = (
    <Pantalla>
      <Cargando />
    </Pantalla>
  );
  if (ruta === '/creditos') return <Suspense fallback={cargando}><Creditos /></Suspense>;
  if (acceso === null) return cargando;
  if (!acceso) return <Acceso alEntrar={() => setAcceso(true)} />;

  const unirse = ruta.match(/^\/unirse\/([\w-]+)$/);
  if (unirse) return <Unirse token={unirse[1]} />;
  if (ruta === '/personajes') return <Suspense fallback={cargando}><MisPersonajes /></Suspense>;
  const heroe = ruta.match(/^\/personajes\/([\w-]+)$/);
  if (heroe) return <Suspense fallback={cargando}><Asistente key={heroe[1]} bibliotecaId={heroe[1]} /></Suspense>;
  const asistente = ruta.match(/^\/c\/([\w-]+)\/personaje$/);
  if (asistente) return <Suspense fallback={cargando}><Asistente key={asistente[1]} campanaId={asistente[1]} /></Suspense>;
  const mesa = ruta.match(/^\/c\/([\w-]+)$/);
  if (mesa) return <Mesa key={mesa[1]} campanaId={mesa[1]} />;
  return <Inicio />;
}
