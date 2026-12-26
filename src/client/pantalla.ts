import { useEffect, useRef, useState, useSyncExternalStore } from 'react';

/** ¿Se cumple esta media query? (para elegir entre el acomodo del celular y el de la computadora) */
export function useMedio(consulta: string): boolean {
  return useSyncExternalStore(
    (avisar) => {
      const m = matchMedia(consulta);
      m.addEventListener('change', avisar);
      return () => m.removeEventListener('change', avisar);
    },
    () => matchMedia(consulta).matches,
    () => false,
  );
}

/**
 * Con el teclado del celular abierto, la mesa mide solo lo que se ve (así la caja de texto queda
 * pegada encima del teclado también en iPhone) y avisa para esconder lo que estorba.
 */
export function useTeclado(): boolean {
  const [abierto, setAbierto] = useState(false);
  const mayor = useRef({ ancho: 0, alto: 0 });
  useEffect(() => {
    const v = window.visualViewport;
    if (!v || !matchMedia('(pointer: coarse)').matches) return;
    const medir = () => {
      const m = mayor.current;
      // Al girar el teléfono se empieza a medir de nuevo.
      if (Math.abs(v.width - m.ancho) > 80) mayor.current = { ancho: v.width, alto: v.height };
      else if (v.height > m.alto) m.alto = v.height;
      const si = v.height < mayor.current.alto * 0.78 && v.scale < 1.1;
      setAbierto(si);
      const raiz = document.getElementById('root');
      if (raiz) raiz.style.height = si ? `${v.height}px` : '';
      // El iPhone empuja la página hacia arriba al escribir: se regresa a su lugar.
      if (si) window.scrollTo(0, 0);
    };
    medir();
    v.addEventListener('resize', medir);
    v.addEventListener('scroll', medir);
    return () => {
      v.removeEventListener('resize', medir);
      v.removeEventListener('scroll', medir);
      const raiz = document.getElementById('root');
      if (raiz) raiz.style.height = '';
    };
  }, []);
  return abierto;
}
