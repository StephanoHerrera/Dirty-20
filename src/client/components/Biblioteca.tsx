import { useEffect, useRef, useState } from 'react';
import { NOMBRE_TIPO_IMAGEN, TIPOS_IMAGEN, type Imagen, type TipoImagen } from '../../shared/imagenes';
import { api, subirImagen, urlImagen } from '../api';
import { AvisoError, Boton, Campo } from '../ui';

export const ICONO_TIPO: Record<TipoImagen, string> = { personaje: '🧝', mapa: '🗺️', objeto: '🗡️', lugar: '🏰' };

/** Miniatura con un ícono decente si la imagen no carga. */
export function Miniatura({ imagen, className = '' }: { imagen: Pick<Imagen, 'id' | 'tipo' | 'nombre'>; className?: string }) {
  const [fallo, setFallo] = useState(false);
  if (fallo) return <span className={`flex items-center justify-center bg-stone-800 text-3xl ${className}`} aria-label={imagen.nombre}>{ICONO_TIPO[imagen.tipo]}</span>;
  return <img src={urlImagen(imagen.id, true)} alt={imagen.nombre} loading="lazy" onError={() => setFallo(true)} className={`object-cover ${className}`} />;
}

/** Pestaña «Imágenes»: biblioteca de la campaña. */
export function Biblioteca({
  campanaId,
  imagenes,
  yo,
  esAnfitrion,
}: {
  campanaId: string;
  imagenes: Imagen[];
  yo: string;
  esAnfitrion: boolean;
}) {
  const [tipo, setTipo] = useState<TipoImagen | 'auto'>('auto');
  const [secreta, setSecreta] = useState(false);
  const [subiendo, setSubiendo] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [encima, setEncima] = useState(false);
  const [abierta, setAbierta] = useState<string | null>(null);
  const archivo = useRef<HTMLInputElement>(null);
  const opciones = useRef({ tipo, secreta });
  opciones.current = { tipo, secreta };

  async function subir(files: Iterable<File>) {
    setError(null);
    for (const f of files) {
      setSubiendo((n) => n + 1);
      try {
        await subirImagen(campanaId, f, opciones.current);
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setSubiendo((n) => n - 1);
      }
    }
  }

  // Pegar una imagen (Ctrl+V) mientras la pestaña está abierta.
  useEffect(() => {
    const pegar = (e: ClipboardEvent) => {
      const files = [...(e.clipboardData?.files ?? [])].filter((f) => f.type.startsWith('image/'));
      if (files.length) {
        e.preventDefault();
        void subir(files);
      }
    };
    addEventListener('paste', pegar);
    return () => removeEventListener('paste', pegar);
  }, [campanaId]);

  const detalle = imagenes.find((i) => i.id === abierta);

  return (
    <div className="space-y-4">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setEncima(true);
        }}
        onDragLeave={() => setEncima(false)}
        onDrop={(e) => {
          e.preventDefault();
          setEncima(false);
          void subir(e.dataTransfer.files);
        }}
        className={`space-y-3 rounded-xl border-2 border-dashed p-4 text-center ${encima ? 'border-amber-400 bg-amber-950/30' : 'border-stone-600'}`}
      >
        <p className="text-sm text-stone-300">Arrastra aquí, pega con Ctrl+V o elige un archivo. PNG, JPG o WebP de hasta 8 MB.</p>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <label className="text-sm">
            <span className="sr-only">Tipo</span>
            <select value={tipo} onChange={(e) => setTipo(e.target.value as TipoImagen | 'auto')} className="rounded border border-stone-600 bg-stone-900 px-2 py-1">
              <option value="auto">Tipo: que lo decida la IA</option>
              {TIPOS_IMAGEN.map((t) => (
                <option key={t} value={t}>
                  {NOMBRE_TIPO_IMAGEN[t]}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-1 text-sm" title="Solo tú y el DM la verán hasta que se revele">
            <input type="checkbox" className="accent-amber-400" checked={secreta} onChange={(e) => setSecreta(e.target.checked)} />
            Secreta
          </label>
        </div>
        <input
          ref={archivo}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files) void subir([...e.target.files]);
            e.target.value = '';
          }}
        />
        <Boton variante="secundario" onClick={() => archivo.current?.click()} disabled={subiendo > 0}>
          {subiendo ? `Subiendo ${subiendo}…` : '📷 Subir imagen'}
        </Boton>
        <AvisoError texto={error} />
      </div>

      {imagenes.length === 0 ? (
        <p className="text-sm text-stone-400">La biblioteca está vacía. Suban mapas, retratos, objetos o lugares: el DM los usará en la historia.</p>
      ) : (
        <ul className="grid grid-cols-2 gap-2">
          {imagenes.map((i) => (
            <li key={i.id}>
              <button type="button" onClick={() => setAbierta(i.id)} className="w-full overflow-hidden rounded-lg border border-stone-700 bg-stone-900 text-left hover:border-amber-400">
                <Miniatura imagen={i} className="h-28 w-full" />
                <span className="block truncate px-2 pt-1 text-sm font-semibold">
                  {i.secreta && '🔒 '}
                  {i.nombre}
                </span>
                <span className="block px-2 pb-1 text-xs text-stone-400">
                  {ICONO_TIPO[i.tipo]} {NOMBRE_TIPO_IMAGEN[i.tipo]}
                  {i.estado === 'describiendo' && ' · la IA la está viendo…'}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {detalle && (
        <DetalleImagen
          key={detalle.id}
          campanaId={campanaId}
          imagen={detalle}
          puedeEditar={detalle.subidaPor === yo || esAnfitrion}
          esAnfitrion={esAnfitrion}
          cerrar={() => setAbierta(null)}
        />
      )}
    </div>
  );
}

function DetalleImagen({ campanaId, imagen, puedeEditar, esAnfitrion, cerrar }: { campanaId: string; imagen: Imagen; puedeEditar: boolean; esAnfitrion: boolean; cerrar: () => void }) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const [nombre, setNombre] = useState(imagen.nombre);
  const [tipo, setTipo] = useState<TipoImagen>(imagen.tipo);
  const [descripcion, setDescripcion] = useState(imagen.descripcion);
  const [etiquetas, setEtiquetas] = useState(imagen.etiquetas.join(', '));
  const [mensaje, setMensaje] = useState<string | null>(null);
  const ruta = `/api/campanas/${campanaId}/imagenes/${imagen.id}`;

  useEffect(() => {
    dialogo.current?.showModal();
  }, []);

  async function hacer(f: () => Promise<unknown>, ok: string, cerrarAl = false) {
    try {
      await f();
      setMensaje(ok);
      if (cerrarAl) dialogo.current?.close();
    } catch (e) {
      setMensaje((e as Error).message);
    }
  }

  return (
    <dialog ref={dialogo} onClose={cerrar} className="m-auto w-[min(40rem,calc(100vw-2rem))] rounded-2xl border border-stone-700 bg-stone-950 p-0 text-stone-100 backdrop:bg-black/70">
      <div className="max-h-[90vh] space-y-3 overflow-y-auto p-4">
        <div className="flex items-center justify-between">
          <h2 className="font-serif text-xl text-amber-300">{imagen.secreta ? '🔒 ' : ''}{imagen.nombre}</h2>
          <Boton variante="fantasma" onClick={() => dialogo.current?.close()} aria-label="Cerrar">
            ✕
          </Boton>
        </div>
        <img src={urlImagen(imagen.id)} alt={imagen.nombre} className="max-h-[50vh] w-full rounded-lg object-contain" />
        {imagen.estado === 'describiendo' && <p className="text-sm text-amber-200">La IA está describiendo la imagen…</p>}
        {mensaje && <p role="status" className="rounded bg-stone-800 px-3 py-1.5 text-sm">{mensaje}</p>}
        {puedeEditar ? (
          <div className="space-y-3">
            <Campo etiqueta="Nombre" value={nombre} maxLength={60} onChange={(e) => setNombre(e.target.value)} />
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-stone-300">Tipo</span>
              <select value={tipo} onChange={(e) => setTipo(e.target.value as TipoImagen)} className="w-full rounded-lg border border-stone-600 bg-stone-900 px-3 py-2">
                {TIPOS_IMAGEN.map((t) => (
                  <option key={t} value={t}>
                    {NOMBRE_TIPO_IMAGEN[t]}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-stone-300">Descripción (es lo único que lee el DM)</span>
              <textarea value={descripcion} maxLength={400} rows={3} onChange={(e) => setDescripcion(e.target.value)} className="w-full rounded-lg border border-stone-600 bg-stone-900 px-3 py-2" />
            </label>
            <Campo etiqueta="Etiquetas (separadas por comas)" value={etiquetas} onChange={(e) => setEtiquetas(e.target.value)} />
            <div className="flex flex-wrap gap-2">
              <Boton
                onClick={() =>
                  hacer(
                    () =>
                      api(ruta, { nombre, tipo, descripcion, etiquetas: etiquetas.split(',').map((x) => x.trim()).filter(Boolean).slice(0, 8) }, 'PATCH'),
                    'Guardado',
                  )
                }
              >
                Guardar
              </Boton>
              {imagen.secreta && (
                <Boton variante="secundario" onClick={() => hacer(() => api(ruta, { secreta: false }, 'PATCH'), 'Revelada: ahora todos la ven')}>
                  👁️ Revelar a todos
                </Boton>
              )}
              {esAnfitrion && (
                <Boton variante="secundario" onClick={() => hacer(() => api(`${ruta}/escena`, {}), 'Ahora está en la escena', true)}>
                  🖼️ Mostrar en la escena
                </Boton>
              )}
              <Boton
                variante="fantasma"
                className="text-red-300"
                onClick={() => confirm(`¿Borrar «${imagen.nombre}»?`) && hacer(() => api(ruta, undefined, 'DELETE'), 'Borrada', true)}
              >
                Borrar
              </Boton>
            </div>
          </div>
        ) : (
          <div className="space-y-1 text-sm">
            <p className="text-stone-300">{imagen.descripcion || 'Sin descripción.'}</p>
            {imagen.etiquetas.length > 0 && <p className="text-stone-400">{imagen.etiquetas.join(' · ')}</p>}
          </div>
        )}
      </div>
    </dialog>
  );
}
