import { useEffect, useRef, useState } from 'react';
import { Castle, Eye, EyeOff, Image as IconoImagen, ImagePlus, Lock, Map as IconoMapa, Megaphone, Mountain, Sword, Trash2, UserRound } from 'lucide-react';
import { NOMBRE_TIPO_IMAGEN, TIPOS_IMAGEN, type Imagen, type TipoImagen } from '../../shared/imagenes';
import { api, subirImagen, urlImagen } from '../api';
import type { Icono } from '../iconos';
import { Aviso, AvisoError, Boton, Campo, Interruptor, Ventana } from '../ui';

export const ICONO_TIPO: Record<TipoImagen, Icono> = { personaje: UserRound, mapa: IconoMapa, objeto: Sword, lugar: Castle };

/** Miniatura con un icono decente si la imagen no carga. */
export function Miniatura({ imagen, className = '' }: { imagen: Pick<Imagen, 'id' | 'tipo' | 'nombre'>; className?: string }) {
  const [fallo, setFallo] = useState(false);
  const Icono = ICONO_TIPO[imagen.tipo];
  if (fallo)
    return (
      <span className={`flex items-center justify-center bg-turquesa-claro text-4xl text-turquesa ${className}`} role="img" aria-label={imagen.nombre}>
        <Icono />
      </span>
    );
  return <img src={urlImagen(imagen.id, true)} alt={imagen.nombre} loading="lazy" onError={() => setFallo(true)} className={`object-cover ${className}`} />;
}

/** Pestaña «Imágenes»: lo que el grupo sube, y desde donde se muestra a toda la mesa. */
export function Biblioteca({
  campanaId,
  imagenes,
  yo,
  esAnfitrion,
  escenaId,
  fondoId,
}: {
  campanaId: string;
  imagenes: Imagen[];
  yo: string;
  esAnfitrion: boolean;
  /** La que ve toda la mesa ahora mismo. */
  escenaId?: string;
  /** La que está fija de fondo. */
  fondoId?: string;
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
        className={`fam-turquesa space-y-3 rounded-3xl border-[3px] border-dashed p-4 transition-colors ${encima ? 'border-turquesa bg-turquesa-claro' : 'border-linea-2 bg-white'}`}
      >
        <input
          ref={archivo}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          multiple
          className="hidden"
          aria-label="Subir imagen"
          onChange={(e) => {
            if (e.target.files) void subir([...e.target.files]);
            e.target.value = '';
          }}
        />
        <Boton variante="familia" className="w-full" onClick={() => archivo.current?.click()} disabled={subiendo > 0}>
          <ImagePlus /> {subiendo ? `Subiendo ${subiendo}…` : 'Subir imagen'}
        </Boton>
        <p className="text-center text-sm text-tinta-3">
          <span className="hidden [@media(hover:hover)]:inline">También puedes arrastrarla aquí o pegarla con Ctrl+V. </span>
          PNG, JPG o WebP de hasta 8 MB.
        </p>
        <select value={tipo} onChange={(e) => setTipo(e.target.value as TipoImagen | 'auto')} className="campo" aria-label="Tipo de imagen">
          <option value="auto">¿Qué es? Que lo decida la IA</option>
          {TIPOS_IMAGEN.map((t) => (
            <option key={t} value={t}>
              {NOMBRE_TIPO_IMAGEN[t]}
            </option>
          ))}
        </select>
        <Interruptor activo={secreta} cambiar={() => setSecreta(!secreta)} Icono={Lock} ayuda="Solo tú y el DM la verán hasta que se revele.">
          Secreta
        </Interruptor>
        <AvisoError texto={error} />
      </div>

      {imagenes.length === 0 ? (
        <p className="px-2 text-center text-[0.95rem] text-tinta-2">Aún no hay imágenes. El DM usa las que suban (mapas, retratos, objetos, lugares) en la historia.</p>
      ) : (
        <ul className="grid grid-cols-2 gap-3">
          {[...imagenes].reverse().map((i) => {
            const IconoTipo = ICONO_TIPO[i.tipo];
            const enEscena = i.id === escenaId;
            return (
              <li key={i.id}>
                <button type="button" onClick={() => setAbierta(i.id)} className={`carta-tocable w-full overflow-hidden ${enEscena ? 'border-amb! shadow-[0_3px_0_var(--amb)]!' : ''}`}>
                  <span className="relative block">
                    <Miniatura imagen={i} className="h-28 w-full" />
                    {(enEscena || i.id === fondoId || i.secreta) && (
                      <span className={`pastilla absolute top-1.5 left-1.5 text-white! ${i.secreta ? 'bg-piedra!' : 'bg-amb!'}`}>
                        {i.secreta ? <Lock className="size-3.5!" /> : <Eye className="size-3.5!" />} {i.secreta ? 'Secreta' : enEscena ? 'En la mesa' : 'De fondo'}
                      </span>
                    )}
                  </span>
                  <span className="block px-2.5 py-1.5 leading-tight">
                    <strong className="block truncate text-[0.95rem]">{i.nombre}</strong>
                    <span className="flex items-center gap-1 text-xs text-tinta-3">
                      <IconoTipo className="size-3.5!" /> {i.estado === 'describiendo' ? 'la IA la está viendo…' : NOMBRE_TIPO_IMAGEN[i.tipo]}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {detalle && (
        <DetalleImagen key={detalle.id} campanaId={campanaId} imagen={detalle} puedeEditar={detalle.subidaPor === yo || esAnfitrion} enEscena={detalle.id === escenaId} deFondo={detalle.id === fondoId} cerrar={() => setAbierta(null)} />
      )}
    </div>
  );
}

function DetalleImagen({ campanaId, imagen, puedeEditar, enEscena, deFondo, cerrar }: { campanaId: string; imagen: Imagen; puedeEditar: boolean; enEscena: boolean; deFondo: boolean; cerrar: () => void }) {
  const [nombre, setNombre] = useState(imagen.nombre);
  const [tipo, setTipo] = useState<TipoImagen>(imagen.tipo);
  const [descripcion, setDescripcion] = useState(imagen.descripcion);
  const [etiquetas, setEtiquetas] = useState(imagen.etiquetas.join(', '));
  const [mensaje, setMensaje] = useState<{ texto: string; error?: boolean } | null>(null);
  const ruta = `/api/campanas/${campanaId}/imagenes/${imagen.id}`;

  async function hacer(f: () => Promise<unknown>, ok: string, alTerminar?: () => void) {
    try {
      await f();
      setMensaje({ texto: ok });
      alTerminar?.();
    } catch (e) {
      setMensaje({ texto: (e as Error).message, error: true });
    }
  }

  return (
    <Ventana titulo={imagen.nombre} Icono={imagen.secreta ? Lock : ICONO_TIPO[imagen.tipo]} familia="turquesa" ancho="42rem" cerrar={cerrar}>
      {(salir) => (
        <div className="space-y-4">
          <img src={urlImagen(imagen.id)} alt={imagen.nombre} className="max-h-[46dvh] w-full rounded-2xl bg-white object-contain" />
          <div className="grid gap-2 sm:grid-cols-2">
            {enEscena ? (
              <Boton variante="secundario" onClick={() => hacer(() => api(`/api/campanas/${campanaId}/escena`, undefined, 'DELETE'), 'La mesa volvió a ver el paisaje', salir)}>
                <EyeOff /> Dejar de mostrar
              </Boton>
            ) : (
              <Boton onClick={() => hacer(() => api(`${ruta}/escena`, {}), 'Ahora la ven todos', salir)}>
                <Megaphone /> Mostrar a todos
              </Boton>
            )}
            {imagen.tipo !== 'mapa' &&
              (deFondo ? (
                <Boton variante="secundario" onClick={() => hacer(() => api(`/api/campanas/${campanaId}/fondo`, undefined, 'DELETE'), 'Ya no está de fondo')}>
                  <Mountain /> Quitar de fondo
                </Boton>
              ) : (
                <Boton variante="secundario" onClick={() => hacer(() => api(`${ruta}/fondo`, {}), 'Quedó de fondo, detrás de la historia')}>
                  <Mountain /> Poner de fondo
                </Boton>
              ))}
          </div>
          {imagen.estado === 'describiendo' && (
            <Aviso familia="turquesa" Icono={IconoImagen}>
              La IA está describiendo la imagen…
            </Aviso>
          )}
          {mensaje && (
            <Aviso familia={mensaje.error ? 'rubi' : 'bosque'} papel="status" className="font-bold">
              {mensaje.texto}
            </Aviso>
          )}
          {puedeEditar ? (
            <div className="space-y-3 border-t border-linea pt-4">
              <Campo etiqueta="Nombre" value={nombre} maxLength={60} onChange={(e) => setNombre(e.target.value)} />
              <label className="block">
                <span className="mb-1 block text-sm font-bold text-tinta-2">Tipo</span>
                <select value={tipo} onChange={(e) => setTipo(e.target.value as TipoImagen)} className="campo">
                  {TIPOS_IMAGEN.map((t) => (
                    <option key={t} value={t}>
                      {NOMBRE_TIPO_IMAGEN[t]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="mb-1 block text-sm font-bold text-tinta-2">Descripción (es lo único que lee el DM)</span>
                <textarea value={descripcion} maxLength={400} rows={3} onChange={(e) => setDescripcion(e.target.value)} className="campo" />
              </label>
              <Campo etiqueta="Etiquetas (separadas por comas)" value={etiquetas} onChange={(e) => setEtiquetas(e.target.value)} />
              <div className="flex flex-wrap gap-2">
                <Boton
                  variante="familia"
                  onClick={() => hacer(() => api(ruta, { nombre, tipo, descripcion, etiquetas: etiquetas.split(',').map((x) => x.trim()).filter(Boolean).slice(0, 8) }, 'PATCH'), 'Guardado')}
                >
                  Guardar
                </Boton>
                {imagen.secreta && (
                  <Boton variante="secundario" onClick={() => hacer(() => api(ruta, { secreta: false }, 'PATCH'), 'Revelada: ahora todos la ven')}>
                    <Eye /> Revelar a todos
                  </Boton>
                )}
                <Boton variante="fantasma" className="ml-auto text-rubi" onClick={() => confirm(`¿Borrar «${imagen.nombre}»? Se borra para todos.`) && hacer(() => api(ruta, undefined, 'DELETE'), 'Borrada', salir)}>
                  <Trash2 /> Borrar
                </Boton>
              </div>
            </div>
          ) : (
            <div className="space-y-1.5 border-t border-linea pt-3">
              <p className="text-tinta-2">{imagen.descripcion || 'Sin descripción.'}</p>
              {imagen.etiquetas.length > 0 && <p className="text-sm text-tinta-3">{imagen.etiquetas.join(' · ')}</p>}
            </div>
          )}
        </div>
      )}
    </Ventana>
  );
}
