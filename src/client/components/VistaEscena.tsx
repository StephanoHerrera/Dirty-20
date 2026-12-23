import { useEffect, useRef, useState } from 'react';
import type { EstadoSala } from '../../shared/types';
import type { PeticionTirada } from '../../shared/schemas';
import { CARAS } from '../../shared/schemas';
import { api, subirImagen, urlImagen } from '../api';
import { ICONO_TIPO, Miniatura } from './Biblioteca';
import { Mapa } from './Escena';

/**
 * Vista grande de la escena: la imagen o el mapa que ve toda la mesa, con una tira de miniaturas
 * para hojear la biblioteca y un botón para subir imágenes hechas por fuera (retratos, lugares,
 * lo que acaba de pasar). Cualquiera puede mostrar una imagen a todos.
 */
export function VistaEscena({
  campanaId,
  estado,
  moverFicha,
}: {
  campanaId: string;
  estado: EstadoSala;
  moverFicha: (mapa: string, id: string, x: number, y: number) => void;
}) {
  const enEscena = estado.juego.escena.imagenId;
  // null = seguir la escena; un id = estoy hojeando otra imagen solo yo.
  const [viendo, setViendo] = useState<string | null>(null);
  const [subiendo, setSubiendo] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const archivo = useRef<HTMLInputElement>(null);

  // Si alguien cambia la escena, todos vuelven a verla.
  useEffect(() => setViendo(null), [enEscena]);

  const id = viendo ?? enEscena;
  const imagen = estado.imagenes.find((i) => i.id === id);
  const lista = [...estado.imagenes].filter((i) => i.estado !== 'describiendo' || i.subidaPor === estado.yo).reverse();
  const esDeEscena = !!imagen && imagen.id === enEscena;

  async function subir(files: FileList | null) {
    if (!files?.length) return;
    setAviso(null);
    setSubiendo(true);
    try {
      let ultima: string | null = null;
      for (const f of files) ultima = (await subirImagen(campanaId, f)).id;
      if (ultima) setViendo(ultima);
      setAviso('Lista. Si quieres que la vean todos, pulsa «Mostrar a todos».');
    } catch (e) {
      setAviso((e as Error).message);
    } finally {
      setSubiendo(false);
      if (archivo.current) archivo.current.value = '';
    }
  }

  async function mostrar(imgId: string) {
    setAviso(null);
    try {
      await api(`/api/campanas/${campanaId}/imagenes/${imgId}/escena`, {});
      setViendo(null);
    } catch (e) {
      setAviso((e as Error).message);
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-stone-900/50">
      <div className="flex items-center gap-2 px-4 pt-2">
        <div className="min-w-0 flex-1">
          <p className="truncate font-serif text-lg text-amber-100">📍 {estado.juego.escena.lugar}</p>
          {estado.juego.escena.objetivo && <p className="truncate text-sm text-stone-300">🎯 {estado.juego.escena.objetivo}</p>}
        </div>
      </div>

      <div className="relative flex min-h-0 flex-1 items-center justify-center px-4 py-2">
        {!imagen ? (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-stone-700 p-4 text-center text-stone-400">
            <span className="text-4xl" aria-hidden>
              🖼️
            </span>
            <p>Aún no hay imagen en la escena.</p>
            <p className="text-sm">Suban retratos, lugares o lo que está pasando (hechos con cualquier generador de imágenes) y muéstrenlos a todos.</p>
          </div>
        ) : imagen.tipo === 'mapa' ? (
          <div className="w-full">
            <Mapa estado={estado} mapa={imagen} moverFicha={moverFicha} />
          </div>
        ) : (
          <img key={imagen.id} src={urlImagen(imagen.id)} alt={imagen.descripcion || imagen.nombre} className="max-h-full max-w-full rounded-lg object-contain shadow-lg" />
        )}
      </div>

      {imagen && (
        <div className="flex flex-wrap items-center gap-2 px-4 pb-1 text-sm">
          <span className="min-w-0 flex-1 truncate text-stone-300">
            {ICONO_TIPO[imagen.tipo]} {imagen.nombre}{' '}
            <span className="text-stone-400">{esDeEscena ? '· la ven todos' : '· solo la ves tú'}</span>
          </span>
          {!esDeEscena && (
            <>
              <button className="rounded-md bg-amber-400 px-3 py-1 font-semibold text-stone-950 hover:bg-amber-300" onClick={() => mostrar(imagen.id)}>
                📣 Mostrar a todos
              </button>
              {enEscena && (
                <button className="rounded-md px-2 py-1 text-stone-300 hover:bg-stone-800" onClick={() => setViendo(null)}>
                  Volver a la escena
                </button>
              )}
            </>
          )}
        </div>
      )}
      {aviso && (
        <p role="status" className="px-4 pb-1 text-sm text-amber-200">
          {aviso}
        </p>
      )}

      <div className="flex gap-2 overflow-x-auto border-t border-stone-800 px-4 py-2" aria-label="Imágenes de la campaña">
        <button
          onClick={() => archivo.current?.click()}
          disabled={subiendo}
          className="flex h-16 w-16 flex-none flex-col items-center justify-center rounded-lg border-2 border-dashed border-stone-600 text-xs text-stone-300 hover:border-amber-400 hover:text-amber-200 disabled:opacity-50"
          aria-label="Subir imagen"
        >
          <span className="text-xl" aria-hidden>
            {subiendo ? '⏳' : '➕'}
          </span>
          {subiendo ? 'Subiendo' : 'Subir'}
        </button>
        <input ref={archivo} type="file" accept="image/png,image/jpeg,image/webp" multiple className="hidden" onChange={(e) => void subir(e.target.files)} />
        {lista.map((i) => (
          <button
            key={i.id}
            onClick={() => setViendo(i.id === enEscena ? null : i.id)}
            title={i.nombre}
            aria-label={`Ver ${i.nombre}`}
            aria-pressed={i.id === id}
            className={`relative h-16 w-16 flex-none overflow-hidden rounded-lg border-2 ${i.id === id ? 'border-amber-400' : 'border-transparent hover:border-stone-500'}`}
          >
            <Miniatura imagen={i} className="h-full w-full" />
            {i.id === enEscena && (
              <span className="absolute right-0.5 bottom-0.5 rounded bg-stone-950/80 px-1 text-[10px] text-amber-200" aria-label="en la escena">
                👁️
              </span>
            )}
            {i.secreta && (
              <span className="absolute top-0.5 left-0.5 rounded bg-stone-950/80 px-1 text-[10px]" aria-label="secreta">
                🔒
              </span>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Dados de un clic debajo del chat. Las opciones completas siguen en la pestaña «Dados». */
export function DadosRapidos({ tirar }: { tirar: (p: PeticionTirada) => Promise<{ ok: boolean; error?: string }> }) {
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="flex flex-wrap items-center gap-1.5 border-t border-stone-800 px-4 py-2" aria-label="Dados rápidos">
      <span className="mr-1 text-sm text-stone-400">🎲 Tirar:</span>
      {CARAS.map((c) => (
        <button
          key={c}
          onClick={async () => {
            const r = await tirar({ caras: c, cantidad: 1, modificador: 0, modo: 'normal' });
            setError(r.ok ? null : (r.error ?? 'No se pudo tirar'));
          }}
          className="min-w-11 rounded-lg border border-stone-600 bg-stone-800 px-2 py-1 text-sm font-semibold hover:border-amber-400 hover:bg-stone-700"
        >
          d{c}
        </button>
      ))}
      {error && (
        <span role="alert" className="text-sm text-red-300">
          {error}
        </span>
      )}
    </div>
  );
}
