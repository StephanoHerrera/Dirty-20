import { useRef, useState } from 'react';
import pregenerados from '../../../content/pregenerados.json';
import { clasePorId, razaPorId } from '../../shared/contenido';
import { Personaje, XP_POR_NIVEL } from '../../shared/personaje';
import { SubirNivel } from './SubirNivel';
import { Termino } from './Termino';
import { api, navegar } from '../api';
import { AvisoError, Boton } from '../ui';
import { Hoja, Retrato, type TirarDesdeHoja } from './Hoja';
import { ElegirEnLaMesa } from './ElegirHeroe';
import { guardarPersonaje, misPersonajes, paraLaMesa } from '../biblioteca';

const PREGENERADOS = pregenerados as { id: string; resumen: string; personaje: { nombre: string; raza: string; subraza?: string; clase: string } }[];

function descargar(p: Personaje) {
  const { estado: _estado, ...limpio } = p;
  const blob = new Blob([JSON.stringify(limpio, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${p.nombre.replace(/[^\p{L}\p{N}]+/gu, '-').toLowerCase() || 'personaje'}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** Pestaña "Mi hoja": la hoja, o las formas de conseguir un personaje. */
export function MiPersonaje({ campanaId, personaje, tirar }: { campanaId: string; personaje?: Personaje; tirar?: TirarDesdeHoja }) {
  const archivo = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [subir, setSubir] = useState(false);
  const [elegir, setElegir] = useState(false);
  const [guardado, setGuardado] = useState(false);
  const tengoGuardados = misPersonajes().length > 0;

  async function importar(f: File) {
    setError(null);
    try {
      const datos = JSON.parse(await f.text());
      const r = Personaje.safeParse(datos);
      if (!r.success) throw new Error('Ese archivo no parece un personaje de esta mesa');
      navegar(`/c/${campanaId}/personaje`, { importado: r.data });
    } catch (e) {
      setError(e instanceof SyntaxError ? 'El archivo no es un JSON válido' : (e as Error).message);
    }
  }

  const botonImportar = (
    <>
      <input ref={archivo} type="file" accept="application/json,.json" className="hidden" onChange={(e) => e.target.files?.[0] && importar(e.target.files[0])} />
      <Boton variante="secundario" onClick={() => archivo.current?.click()}>
        📂 Importar
      </Boton>
    </>
  );

  if (personaje) {
    const siguiente = XP_POR_NIVEL[personaje.nivel];
    const puedeSubir = personaje.nivel < 5 && personaje.xp >= siguiente;
    return (
      <div className="space-y-3">
        {personaje.nivel < 5 && (
          <div>
            <div className="mb-1 flex justify-between text-xs text-stone-400">
              <Termino id="xp">Experiencia</Termino>
              <span className="tabular-nums">
                {personaje.xp} / {siguiente} PX
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-stone-700" role="meter" aria-valuemin={0} aria-valuemax={siguiente} aria-valuenow={personaje.xp} aria-label="Experiencia">
              <div className="h-full bg-amber-400" style={{ width: `${Math.min(100, (personaje.xp / siguiente) * 100)}%` }} />
            </div>
          </div>
        )}
        {puedeSubir && (
          <Boton className="anim-brillo w-full" onClick={() => setSubir(true)}>
            ⭐ ¡Subir a nivel {personaje.nivel + 1}!
          </Boton>
        )}
        {subir && <SubirNivel campanaId={campanaId} p={personaje} cerrar={() => setSubir(false)} />}
        {/* Acciones secundarias: pequeñas, para que la hoja sea lo principal. */}
        <div className="flex flex-wrap gap-1.5 [&>button]:px-3 [&>button]:py-1.5 [&>button]:text-sm">
          <Boton variante="secundario" onClick={() => navegar(`/c/${campanaId}/personaje`)}>
            ✏️ Editar
          </Boton>
          <Boton variante="secundario" onClick={() => descargar(personaje)}>
            📤 Exportar
          </Boton>
          <Boton
            variante="secundario"
            disabled={guardado}
            title="Para jugar con este personaje en otra partida desde este dispositivo"
            onClick={() => {
              // Si ya estaba guardado con el mismo nombre, se actualiza en vez de duplicarse.
              const ya = misPersonajes().find((g) => g.personaje.nombre === personaje.nombre);
              guardarPersonaje(paraLaMesa(personaje), ya?.id);
              setGuardado(true);
            }}
          >
            {guardado ? '✅ Guardado en Mis personajes' : '🧙 Guardar en Mis personajes'}
          </Boton>
          {botonImportar}
        </div>
        <AvisoError texto={error} />
        <Hoja p={personaje} tirar={tirar} />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-stone-200">Aún no tienes personaje. Elige cómo empezar:</p>
      {elegir && <ElegirEnLaMesa campanaId={campanaId} cerrar={() => setElegir(false)} />}
      <div className="flex flex-wrap gap-2">
        {tengoGuardados && <Boton onClick={() => setElegir(true)}>🧙 De Mis personajes</Boton>}
        <Boton onClick={() => navegar(`/c/${campanaId}/personaje`)}>Crear paso a paso</Boton>
        {botonImportar}
      </div>
      <AvisoError texto={error} />
      <h3 className="font-serif text-lg text-amber-200">…o elige uno listo para jugar</h3>
      <ul className="space-y-2">
        {PREGENERADOS.map((x) => {
          const raza = razaPorId.get(x.personaje.raza);
          const sub = raza?.subrazas?.find((s) => s.id === x.personaje.subraza);
          return (
            <li key={x.id}>
              <button
                type="button"
                disabled={ocupado}
                onClick={async () => {
                  setOcupado(true);
                  setError(null);
                  try {
                    await api(`/api/campanas/${campanaId}/personaje/pregenerado`, { id: x.id });
                  } catch (e) {
                    setError((e as Error).message);
                  } finally {
                    setOcupado(false);
                  }
                }}
                className="flex w-full items-center gap-3 rounded-xl border border-stone-700 bg-stone-900 p-3 text-left hover:border-amber-400 disabled:opacity-50"
              >
                <Retrato nombre={x.personaje.nombre} />
                <span>
                  <span className="block font-semibold">{x.personaje.nombre}</span>
                  <span className="block text-sm text-amber-200">
                    {sub?.nombre ?? raza?.nombre} · {clasePorId.get(x.personaje.clase)?.nombre}
                  </span>
                  <span className="block text-sm text-stone-300">{x.resumen}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
