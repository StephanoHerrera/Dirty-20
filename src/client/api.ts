/** Llamadas HTTP al servidor. Lanza Error con el mensaje en español del servidor. */
export async function api<T = unknown>(ruta: string, cuerpo?: unknown, metodo?: 'PUT' | 'DELETE'): Promise<T> {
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
