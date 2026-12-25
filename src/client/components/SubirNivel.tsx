import { useEffect, useRef, useState } from 'react';
import { CARS, HABILIDADES, NOMBRE_CAR, clasePorId, type Car } from '../../shared/contenido';
import {
  NIVEL_ESTILO,
  calcular,
  conjurosAElegir,
  conjurosDisponibles,
  habilidadesFijas,
  mejorasDisponibles,
  trucosDeRaza,
  trucoDeRazaEnListaDeClase,
  validarPersonaje,
  type Personaje,
} from '../../shared/personaje';
import { api } from '../api';
import { Boton } from '../ui';
import { ESTILOS, ListaConjuros } from '../pages/asistente/Pasos4a7';
import { Casilla, Contador, alternar } from '../pages/asistente/comun';
import { Termino } from './Termino';

/** Diálogo para subir un nivel: muestra lo nuevo y pide solo lo que hay que elegir. */
export function SubirNivel({ campanaId, p, cerrar }: { campanaId: string; p: Personaje; cerrar: () => void }) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const clase = clasePorId.get(p.clase)!;
  const n = p.nivel + 1;
  const [nuevo, setNuevo] = useState<Personaje>({ ...p, nivel: n });
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const cambiar = (c: Partial<Personaje>) => setNuevo((x) => ({ ...x, ...c }));

  useEffect(() => {
    dialogo.current?.showModal();
  }, []);

  const antes = calcular(p);
  const despues = calcular(nuevo);
  const rasgos = [
    ...clase.rasgos.filter((r) => r.nivel === n),
    ...(clase.subclase.nivel <= n ? clase.subclase.rasgos.filter((r) => r.nivel === n) : []),
  ];
  const conSubclase = clase.subclase.nivel === n;

  // Elecciones de este nivel
  const mejoras = mejorasDisponibles(n) - mejorasDisponibles(p.nivel);
  const pideEstilo = NIVEL_ESTILO[p.clase] === n;
  const bardo3 = p.clase === 'bardo' && n === 3;
  const fijas = habilidadesFijas(p);
  const extraHabilidades = bardo3 ? nuevo.habilidades.length - p.habilidades.length : 0;
  const { fijos: trucosFijos } = trucosDeRaza(p);
  const m = despues.magia;
  const trucosClase = m ? conjurosDisponibles(p.clase, 0) : [];
  const trucosPropios = nuevo.trucos.filter((t) => trucosClase.some((s) => s.id === t) && !trucosFijos.includes(t));
  // Alto elfo mago o inventor: su truco de raza está en la misma lista y cuenta junto con los de clase.
  const maxTrucos = (m?.trucos ?? 0) + (trucoDeRazaEnListaDeClase(p) ? 1 : 0);
  const disponibles = m ? Array.from({ length: m.nivelMax }, (_, i) => conjurosDisponibles(p.clase, i + 1)).flat() : [];
  const maxConjuros = m ? conjurosAElegir(nuevo) : 0;

  const errores = validarPersonaje(nuevo);
  const faltan: string[] = [];
  if (nuevo.mejoras.length < mejorasDisponibles(n)) faltan.push('Elige tu mejora de característica');
  if (pideEstilo && !nuevo.estiloCombate) faltan.push('Elige un estilo de combate');
  if (bardo3 && (extraHabilidades < 3 || nuevo.pericias.length < 2)) faltan.push('Elige 3 habilidades y 2 pericias');
  if (m && trucosPropios.length < maxTrucos) faltan.push('Te faltan trucos');
  if (m && nuevo.conjuros.filter((s) => !m.siempre.includes(s)).length < maxConjuros) faltan.push('Te faltan conjuros');

  async function guardar() {
    setGuardando(true);
    setError(null);
    try {
      await api(`/api/campanas/${campanaId}/personaje`, { personaje: { ...nuevo, conjuros: [...new Set([...(m?.siempre ?? []), ...nuevo.conjuros])] } }, 'PUT');
      dialogo.current?.close();
    } catch (e) {
      setError((e as Error).message);
      setGuardando(false);
    }
  }

  return (
    <dialog ref={dialogo} onClose={cerrar} className="m-auto w-[min(46rem,calc(100vw-1rem))] rounded-2xl border border-amber-700 bg-stone-950 p-0 text-stone-100 backdrop:bg-black/70">
      <div className="max-h-[90vh] space-y-5 overflow-y-auto p-5">
        <header className="flex items-center justify-between">
          <h2 className="font-serif text-2xl text-amber-300">
            ⭐ {p.nombre} sube a nivel {n}
          </h2>
          <Boton variante="fantasma" onClick={() => dialogo.current?.close()} aria-label="Cerrar">
            ✕
          </Boton>
        </header>

        <section className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl bg-stone-900 p-2">
            <div className="text-xs text-stone-400">
              <Termino id="pg">PG máximos</Termino>
            </div>
            <div className="text-xl font-bold">
              {antes.pvMax} → {despues.pvMax}
            </div>
          </div>
          <div className="rounded-xl bg-stone-900 p-2">
            <div className="text-xs text-stone-400">
              <Termino id="competencia">Competencia</Termino>
            </div>
            <div className="text-xl font-bold">
              +{antes.competencia} → +{despues.competencia}
            </div>
          </div>
          <div className="rounded-xl bg-stone-900 p-2">
            <div className="text-xs text-stone-400">
              <Termino id="espacio-conjuro">Espacios</Termino>
            </div>
            <div className="text-xl font-bold">{despues.magia?.espacios.filter(Boolean).join(' / ') || '—'}</div>
          </div>
        </section>

        {(rasgos.length > 0 || conSubclase) && (
          <section className="space-y-1">
            <h3 className="font-serif text-lg text-amber-200">Lo nuevo</h3>
            {conSubclase && <p className="text-sm text-amber-100">Tu camino: {clase.subclase.nombre}.</p>}
            <ul className="space-y-1 text-sm">
              {rasgos.map((r) => (
                <li key={r.nombre}>
                  <strong>{r.nombre}.</strong> <span className="text-stone-300">{r.texto}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {mejoras > 0 && (
          <section className="space-y-2">
            <h3 className="font-serif text-lg text-amber-200">
              <Termino id="mejora-caracteristica">Mejora de característica</Termino>
            </h3>
            <p className="text-sm text-stone-300">Elige dos veces (puede ser la misma característica para +2).</p>
            <div className="flex flex-wrap gap-3">
              {[0, 1].map((i) => (
                <select
                  key={i}
                  aria-label={`Mejora ${i + 1}`}
                  value={nuevo.mejoras[p.mejoras.length + i] ?? ''}
                  onChange={(e) => {
                    const xs = [...nuevo.mejoras];
                    xs[p.mejoras.length + i] = e.target.value as Car;
                    cambiar({ mejoras: xs.filter(Boolean) });
                  }}
                  className="rounded-xl border border-stone-600 bg-stone-950/60 focus:border-amber-400 px-3 py-2"
                >
                  <option value="">+1 a…</option>
                  {CARS.map((c) => (
                    <option key={c} value={c} disabled={despues.puntuaciones[c] >= 20 && nuevo.mejoras[p.mejoras.length + i] !== c}>
                      {NOMBRE_CAR[c]} ({despues.puntuaciones[c]})
                    </option>
                  ))}
                </select>
              ))}
            </div>
          </section>
        )}

        {pideEstilo && (
          <fieldset className="space-y-2">
            <legend className="font-serif text-lg text-amber-200">Estilo de combate</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {ESTILOS.filter(([id]) => p.clase !== 'paladin' || id !== 'tiro-con-arco').map(([id, nombre, texto]) => (
                <label key={id} className={`cursor-pointer rounded-xl border p-2 text-sm ${nuevo.estiloCombate === id ? 'border-amber-400' : 'border-stone-700'}`}>
                  <input type="radio" name="estilo-nivel" className="mr-2 accent-amber-400" checked={nuevo.estiloCombate === id} onChange={() => cambiar({ estiloCombate: id })} />
                  <strong>{nombre}</strong> <span className="text-stone-300">{texto}</span>
                </label>
              ))}
            </div>
          </fieldset>
        )}

        {bardo3 && (
          <section className="space-y-2">
            <h3 className="font-serif text-lg text-amber-200">Colegio del Conocimiento</h3>
            <Contador actual={extraHabilidades} total={3} texto="Habilidades nuevas" />
            <div className="grid gap-x-4 sm:grid-cols-2">
              {HABILIDADES.filter((h) => !fijas.includes(h.id) && !p.habilidades.includes(h.id)).map((h) => {
                const marcada = nuevo.habilidades.includes(h.id);
                return (
                  <Casilla key={h.id} marcada={marcada} deshabilitada={!marcada && extraHabilidades >= 3} onChange={(v) => cambiar({ habilidades: alternar(nuevo.habilidades, h.id, v) })}>
                    {h.nombre}
                  </Casilla>
                );
              })}
            </div>
            <Contador actual={nuevo.pericias.length} total={2} texto="Pericias" />
            <div className="grid gap-x-4 sm:grid-cols-2">
              {[...fijas, ...nuevo.habilidades].map((h) => {
                const marcada = nuevo.pericias.includes(h);
                return (
                  <Casilla key={h} marcada={marcada} deshabilitada={!marcada && nuevo.pericias.length >= 2} onChange={(v) => cambiar({ pericias: alternar(nuevo.pericias, h, v) })}>
                    {HABILIDADES.find((x) => x.id === h)?.nombre}
                  </Casilla>
                );
              })}
            </div>
          </section>
        )}

        {m && m.trucos > 0 && m.trucos > (antes.magia?.trucos ?? 0) && (
          <ListaConjuros
            titulo="Trucos"
            conjuros={trucosClase}
            elegidos={trucosPropios}
            max={maxTrucos}
            alCambiar={(ids) => cambiar({ trucos: [...nuevo.trucos.filter((t) => !trucosClase.some((s) => s.id === t) || trucosFijos.includes(t)), ...ids] })}
          />
        )}
        {m && maxConjuros > 0 && (
          <ListaConjuros
            titulo={p.clase === 'mago' ? 'Conjuros de tu libro' : m.preparables ? 'Conjuros preparados' : 'Conjuros conocidos'}
            conjuros={disponibles}
            elegidos={nuevo.conjuros}
            fijos={m.siempre}
            max={maxConjuros}
            alCambiar={(ids) => cambiar({ conjuros: ids, preparados: nuevo.preparados.filter((x) => ids.includes(x)) })}
          />
        )}
        {p.clase === 'mago' && m && (
          <ListaConjuros
            titulo="Preparados hoy"
            conjuros={disponibles.filter((s) => nuevo.conjuros.includes(s.id))}
            elegidos={nuevo.preparados}
            max={Math.min(m.preparables ?? 0, nuevo.conjuros.length)}
            alCambiar={(ids) => cambiar({ preparados: ids })}
          />
        )}

        {(error || (faltan.length === 0 && errores.length > 0)) && (
          <p role="alert" className="rounded-xl border border-red-800 bg-red-950/50 px-3 py-2 text-sm text-red-200">
            {error ?? errores.join('. ')}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <Boton disabled={guardando || faltan.length > 0 || errores.length > 0} onClick={guardar}>
            ⭐ Subir a nivel {n}
          </Boton>
          {faltan[0] && <span className="text-sm text-amber-200">{faltan[0]}</span>}
        </div>
      </div>
    </dialog>
  );
}
