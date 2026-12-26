import { useRef, useState } from 'react';
import { Check, Download, FolderOpen, Pencil, Save, Star, UserRound, WandSparkles } from 'lucide-react';
import pregenerados from '../../../content/pregenerados.json';
import { clasePorId, razaPorId } from '../../shared/contenido';
import { Personaje, XP_POR_NIVEL, puedeSubir } from '../../shared/personaje';
import { SubirNivel } from './SubirNivel';
import { Termino } from './Termino';
import { api, navegar } from '../api';
import { AvisoError, Boton } from '../ui';
import { Hoja, Retrato, type TirarDesdeHoja } from './Hoja';
import { ElegirEnLaMesa } from './ElegirHeroe';
import { descargarPersonaje, guardarPersonaje, misPersonajes, paraLaMesa } from '../biblioteca';

const PREGENERADOS = pregenerados as { id: string; resumen: string; personaje: { nombre: string; raza: string; subraza?: string; clase: string } }[];

/** Pestaña «Hoja»: la hoja, o las formas de conseguir un personaje. */
export function MiPersonaje({ campanaId, personaje, tirar, color }: { campanaId: string; personaje?: Personaje; tirar?: TirarDesdeHoja; color?: string }) {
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
      <Boton variante="secundario" tam={personaje ? 'chico' : undefined} onClick={() => archivo.current?.click()}>
        <FolderOpen /> Importar
      </Boton>
    </>
  );

  if (personaje) {
    const siguiente = XP_POR_NIVEL[personaje.nivel];
    return (
      <div className="space-y-4">
        {puedeSubir(personaje) && (
          <Boton tam="grande" className="destello w-full" onClick={() => setSubir(true)}>
            <Star className="fill-current" /> ¡Subir a nivel {personaje.nivel + 1}!
          </Boton>
        )}
        {subir && <SubirNivel campanaId={campanaId} p={personaje} cerrar={() => setSubir(false)} />}
        <Hoja p={personaje} tirar={tirar} color={color} />
        {personaje.nivel < 5 && (
          <div className="carta px-3 py-2.5">
            <div className="mb-1 flex justify-between text-sm font-bold">
              <Termino id="xp">Experiencia</Termino>
              <span className="text-tinta-3 tabular-nums">
                {personaje.xp} / {siguiente} PX
              </span>
            </div>
            <div className="h-3 overflow-hidden rounded-full bg-[#eee6d3]" role="meter" aria-valuemin={0} aria-valuemax={siguiente} aria-valuenow={personaje.xp} aria-label="Experiencia">
              <div className="h-full origin-left rounded-full bg-oro transition-transform duration-700" style={{ transform: `scaleX(${Math.min(1, personaje.xp / siguiente)})` }} />
            </div>
          </div>
        )}
        <AvisoError texto={error} />
        {/* Lo que casi no se usa, al final. */}
        <div className="flex flex-wrap gap-2 border-t border-linea pt-4">
          <Boton variante="secundario" tam="chico" onClick={() => navegar(`/c/${campanaId}/personaje`)}>
            <Pencil /> Editar
          </Boton>
          <Boton
            variante="secundario"
            tam="chico"
            disabled={guardado}
            title="Para jugar con este personaje en otra partida desde este dispositivo"
            onClick={() => {
              // Si ya estaba guardado con el mismo nombre, se actualiza en vez de duplicarse.
              const ya = misPersonajes().find((g) => g.personaje.nombre === personaje.nombre);
              guardarPersonaje(paraLaMesa(personaje), ya?.id);
              setGuardado(true);
            }}
          >
            {guardado ? <Check /> : <Save />} {guardado ? 'Guardado en Mis personajes' : 'Guardar en Mis personajes'}
          </Boton>
          <Boton variante="secundario" tam="chico" onClick={() => descargarPersonaje(personaje)}>
            <Download /> Exportar
          </Boton>
          {botonImportar}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="fam-amb flex items-center gap-3">
        <span className="insignia size-12 rounded-2xl text-xl" aria-hidden>
          <UserRound />
        </span>
        <div>
          <h2 className="titulo text-[1.7rem]">¿Quién vas a ser?</h2>
          <p className="text-[0.95rem] text-tinta-2">Elige cómo empezar.</p>
        </div>
      </div>
      {elegir && <ElegirEnLaMesa campanaId={campanaId} cerrar={() => setElegir(false)} />}
      <div className="grid gap-2">
        {tengoGuardados && (
          <Boton onClick={() => setElegir(true)}>
            <UserRound /> Usar uno de Mis personajes
          </Boton>
        )}
        <Boton variante={tengoGuardados ? 'secundario' : 'primario'} onClick={() => navegar(`/c/${campanaId}/personaje`)}>
          <WandSparkles /> Crear paso a paso
        </Boton>
        {botonImportar}
      </div>
      <AvisoError texto={error} />
      <h3 className="titulo lanza pt-1 text-[1.35rem] text-amb-tinta">O elige uno listo para jugar</h3>
      <ul className="space-y-2.5">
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
                className="carta-tocable flex w-full items-center gap-3 p-3"
              >
                <Retrato nombre={x.personaje.nombre} clase={x.personaje.clase} color={color ?? '#6d45bd'} />
                <span className="min-w-0 leading-snug">
                  <strong className="block">{x.personaje.nombre}</strong>
                  <span className="block text-sm font-bold text-amb-tinta">
                    {sub?.nombre ?? raza?.nombre} · {clasePorId.get(x.personaje.clase)?.nombre}
                  </span>
                  <span className="block text-sm text-tinta-2">{x.resumen}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
