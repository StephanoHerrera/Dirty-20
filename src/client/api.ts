/** Llamadas HTTP al servidor. Lanza Error con el mensaje en español del servidor. */
export async function api<T = unknown>(ruta: string, cuerpo?: unknown, metodo?: 'PUT' | 'PATCH' | 'DELETE'): Promise<T> {
  const r = await fetch(ruta, {
    method: metodo ?? (cuerpo === undefined ? 'GET' : 'POST'),
    headers: cuerpo === undefined ? {} : { 'content-type': 'application/json' },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
    credentials: 'same-origin',
  });
  const datos = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(datos.error ?? 'No se pudo conectar con el servidor');
  return datos as T;
}

export function navegar(ruta: string, estado: unknown = null) {
  history.pushState(estado, '', ruta);
  dispatchEvent(new PopStateEvent('popstate'));
}

/** Preferencias de este navegador. Nunca falla si el almacenamiento está bloqueado. */
export const local = {
  leer<T>(clave: string, porDefecto: T): T {
    try {
      const v = localStorage.getItem(clave);
      return v === null ? porDefecto : (JSON.parse(v) as T);
    } catch {
      return porDefecto;
    }
  },
  guardar(clave: string, valor: unknown) {
    try {
      localStorage.setItem(clave, JSON.stringify(valor));
    } catch {
      /* sin almacenamiento */
    }
  },
};

export interface CampanaReciente {
  id: string;
  nombre: string;
}

export function recordarCampana(c: CampanaReciente) {
  const lista = local.leer<CampanaReciente[]>('campanas', []).filter((x) => x.id !== c.id);
  local.guardar('campanas', [c, ...lista].slice(0, 10));
}

const TIPOS_ACEPTADOS = ['image/png', 'image/jpeg', 'image/webp'];

/** Sube una imagen a la biblioteca. Revisa tipo y tamaño antes de mandarla. */
export async function subirImagen(campanaId: string, archivo: File | Blob, opciones: { tipo?: string; secreta?: boolean; nombre?: string } = {}) {
  if (archivo.type && !TIPOS_ACEPTADOS.includes(archivo.type)) throw new Error('Solo se aceptan imágenes PNG, JPG o WebP');
  if (archivo.size > 8 * 1024 * 1024) throw new Error('La imagen pesa más de 8 MB');
  const q = new URLSearchParams({ tipo: opciones.tipo ?? 'auto', secreta: opciones.secreta ? '1' : '0', ...(opciones.nombre ? { nombre: opciones.nombre } : {}) });
  const r = await fetch(`/api/campanas/${campanaId}/imagenes?${q}`, {
    method: 'POST',
    headers: { 'content-type': 'application/octet-stream' },
    body: archivo,
    credentials: 'same-origin',
  }).catch(() => {
    throw new Error('No se pudo subir la imagen');
  });
  const datos = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(datos.error ?? 'No se pudo subir la imagen');
  return datos.imagen as import('../shared/imagenes').Imagen;
}

export const urlImagen = (id: string, mini = false) => `/api/imagenes/${id}${mini ? '?mini=1' : ''}`;
