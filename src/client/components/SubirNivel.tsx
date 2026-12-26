import { useState } from 'react';
import { ArrowRight, Dumbbell, Gem, GraduationCap, Heart, Music, Sparkles, Star, Swords } from 'lucide-react';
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
import { AvisoError, Boton, Ventana } from '../ui';
import { ESTILOS, ListaConjuros } from '../pages/asistente/Pasos4a7';
import { Casilla, Contador, alternar } from '../pages/asistente/comun';
import { Termino } from './Termino';

/** Diálogo para subir un nivel: muestra lo nuevo y pide solo lo que hay que elegir. */
export function SubirNivel({ campanaId, p, cerrar }: { campanaId: string; p: Personaje; cerrar: () => void }) {
  const clase = clasePorId.get(p.clase)!;
  const n = p.nivel + 1;
  const [nuevo, setNuevo] = useState<Personaje>({ ...p, nivel: n });
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const cambiar = (c: Partial<Personaje>) => setNuevo((x) => ({ ...x, ...c }));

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

  async function guardar(salir: () => void) {
    setGuardando(true);
    setError(null);
    try {
      await api(`/api/campanas/${campanaId}/personaje`, { personaje: { ...nuevo, conjuros: [...new Set([...(m?.siempre ?? []), ...nuevo.conjuros])] } }, 'PUT');
      salir();
    } catch (e) {
      setError((e as Error).message);
      setGuardando(false);
    }
  }

  const cambio = (Icono: typeof Heart, familia: string, titulo: React.ReactNode, de: React.ReactNode, a: React.ReactNode) => (
    <div className={`carta fam-${familia} flex flex-col items-center gap-1 px-1.5 py-3 text-center`}>
      <Icono className="size-6!" style={{ color: 'var(--f)' }} aria-hidden />
      <span className="flex items-center gap-1 text-xl leading-none font-extrabold tabular-nums">
        {de !== null && de !== a && (
          <>
            <span className="text-base text-tinta-3">{de}</span> <ArrowRight className="size-3.5! text-tinta-3" aria-label="pasa a" />
          </>
        )}
        {a}
      </span>
      <span className="text-xs font-bold text-tinta-3">{titulo}</span>
    </div>
  );
  const titulo = (Icono: typeof Heart, familia: string, texto: React.ReactNode) => (
    <h3 className={`fam-${familia} flex items-center gap-2.5`} style={{ color: 'var(--f-tinta)' }}>
      <span className="insignia" aria-hidden>
        <Icono />
      </span>
      <span className="titulo lanza flex-1 text-[1.35rem]">{texto}</span>
    </h3>
  );

  return (
    <Ventana
      titulo={`${p.nombre} sube a nivel ${n}`}
      Icono={Star}
      familia="oro"
      ancho="46rem"
      cerrar={cerrar}
      pie={(salir) => (
        <>
          {faltan[0] && <span className="min-w-0 flex-1 font-bold text-brasa-tinta">{faltan[0]}</span>}
          <Boton className={faltan[0] ? '' : 'destello w-full'} disabled={guardando || faltan.length > 0 || errores.length > 0} onClick={() => void guardar(salir)}>
            <Star className="fill-current" /> Subir a nivel {n}
          </Boton>
        </>
      )}
    >
      <div className="space-y-5">
        <section className="grid grid-cols-3 gap-2">
          {cambio(Heart, 'rubi', <Termino id="pg">Vida máxima</Termino>, antes.pvMax, despues.pvMax)}
          {cambio(GraduationCap, 'violeta', <Termino id="competencia">Competencia</Termino>, `+${antes.competencia}`, `+${despues.competencia}`)}
          {cambio(Gem, 'cielo', <Termino id="espacio-conjuro">Espacios</Termino>, null, despues.magia?.espacios.filter(Boolean).join(' / ') || '—')}
        </section>

        {(rasgos.length > 0 || conSubclase) && (
          <section className="space-y-2">
            {titulo(Sparkles, 'oro', 'Lo nuevo')}
            {conSubclase && <p className="font-bold text-oro-tinta">Tu camino: {clase.subclase.nombre}.</p>}
            <ul className="space-y-2">
              {rasgos.map((r) => (
                <li key={r.nombre} className="aviso fam-oro px-3 py-2 text-[0.95rem]">
                  <strong>{r.nombre}.</strong> {r.texto}
                </li>
              ))}
            </ul>
          </section>
        )}

        {mejoras > 0 && (
          <section className="space-y-2">
            {titulo(Dumbbell, 'brasa', <Termino id="mejora-caracteristica">Mejora de característica</Termino>)}
            <p className="text-sm text-tinta-2">Elige dos veces (puede ser la misma característica para +2).</p>
            <div className="grid gap-3 sm:grid-cols-2">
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
                  className="campo"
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
            <legend className="w-full">{titulo(Swords, 'rubi', 'Estilo de combate')}</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {ESTILOS.filter(([id]) => p.clase !== 'paladin' || id !== 'tiro-con-arco').map(([id, nombre, texto]) => (
                <label key={id} className="carta-tocable p-3 text-[0.95rem]">
                  <input type="radio" name="estilo-nivel" className="mr-2" checked={nuevo.estiloCombate === id} onChange={() => cambiar({ estiloCombate: id })} />
                  <strong>{nombre}</strong> <span className="text-tinta-2">{texto}</span>
                </label>
              ))}
            </div>
          </fieldset>
        )}

        {bardo3 && (
          <section className="space-y-2">
            {titulo(Music, 'rosa', 'Colegio del Conocimiento')}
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

        <AvisoError texto={error ?? (faltan.length === 0 && errores.length ? errores.join('. ') : null)} />
      </div>
    </Ventana>
  );
}
