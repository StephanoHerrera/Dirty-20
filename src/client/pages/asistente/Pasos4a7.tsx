import { useEffect, useRef, useState } from 'react';
import { Backpack, Brain, Check, ChevronDown, Coins, Dices, HeartPulse, ImagePlus, Languages, PartyPopper, RotateCcw, Shirt, Sparkles, Star, Swords, X, Zap } from 'lucide-react';
import { api, subirImagen } from '../../api';
import type { Imagen } from '../../../shared/imagenes';
import { Miniatura } from '../../components/Biblioteca';
import { Retrato } from '../../components/Hoja';
import {
  ARMADURAS,
  ARMAS,
  HABILIDADES,
  OBJETOS,
  TRASFONDOS,
  clasePorId,
  armaduraPorId,
  conjuroPorId,
  habilidadPorId,
  nombreObjeto,
  razaPorId,
  trasfondoPorId,
  type Conjuro,
} from '../../../shared/contenido';
import {
  calcular,
  conjurosAElegir,
  conjurosDisponibles,
  habilidadesAElegir,
  habilidadesFijas,
  idiomasAElegir,
  opcionesHabilidades,
  trucosDeRaza,
  trucoDeRazaEnListaDeClase,
  validarPersonaje,
  type Personaje,
} from '../../../shared/personaje';
import { CONJUROS } from '../../../shared/contenido';
import { Aviso, Boton, Campo } from '../../ui';
import { COLOR_CAR, type Familia, type Icono } from '../../iconos';
import { Termino } from '../../components/Termino';
import { Hoja } from '../../components/Hoja';
import { alAzar, equipoRecomendado, generarNombre } from '../../generadores';
import { Casilla, Contador, Subtitulo, TarjetaOpcion, Tarjetas, alternar, type Cambiar } from './comun';

const IDIOMAS = ['común', 'elfo', 'enano', 'gnomo', 'mediano', 'orco', 'goblin', 'gigante', 'dracónico', 'infernal', 'abisal', 'celestial', 'silvano', 'profundo'];
export const ESTILOS = [
  ['defensa', 'Defensa', '+1 a la CA con armadura.'],
  ['duelo', 'Duelo', '+2 al daño con un arma en una mano y nada en la otra.'],
  ['tiro-con-arco', 'Tiro con arco', '+2 al ataque con armas a distancia.'],
  ['armas-a-dos-manos', 'Armas a dos manos', 'Repites los 1 y 2 de daño con armas a dos manos.'],
  ['proteccion', 'Protección', 'Con escudo, das desventaja a un ataque contra un aliado cercano.'],
  ['dos-armas', 'Combate con dos armas', 'Sumas tu modificador al daño del segundo ataque.'],
] as const;

/* ---------- 4. Trasfondo y habilidades ---------- */

export function PasoTrasfondo({ p, cambiar }: { p: Personaje; cambiar: Cambiar }) {
  const clase = clasePorId.get(p.clase);
  const raza = razaPorId.get(p.raza);
  const fijas = habilidadesFijas(p);
  const opciones = opcionesHabilidades(p);
  const elegidas = p.habilidades.filter((h) => !fijas.includes(h));
  const deClase = Math.min(elegidas.filter((h) => opciones.includes(h)).length, clase?.habilidades.elige ?? 0);
  const extraRaza = raza?.habilidadesElegibles ?? 0;
  const total = habilidadesAElegir(p);
  const nIdiomas = idiomasAElegir(p);
  const maxPericias = clase?.pericia ?? 0;

  const puedeMarcar = (h: string) =>
    (opciones.includes(h) && deClase < (clase?.habilidades.elige ?? 0)) || elegidas.length - deClase < extraRaza;

  return (
    <div className="space-y-6">
      <section className="space-y-3">
        <p className="text-tinta-2">
          El <Termino id="trasfondo">trasfondo</Termino> es lo que hacías antes de ser aventurero.
        </p>
        <Tarjetas>
          {TRASFONDOS.map((t) => (
            <TarjetaOpcion
              key={t.id}
              titulo={t.nombre}
              elegida={p.trasfondo === t.id}
              onClick={() => cambiar({ trasfondo: t.id, habilidades: p.habilidades.filter((h) => !t.habilidades.includes(h)), pericias: [], idiomas: p.idiomas.slice(0, idiomasAElegir({ ...p, trasfondo: t.id })) })}
            >
              <span className="text-sm text-tinta-2">{t.resumen}</span>
              <span className="text-[0.8rem] font-extrabold text-amb-tinta">{t.habilidades.map((h) => habilidadPorId.get(h)?.nombre).join(' y ')}</span>
            </TarjetaOpcion>
          ))}
        </Tarjetas>
        {trasfondoPorId.get(p.trasfondo) && (
          <p className="aviso fam-oro anim-subir px-3.5 py-2.5 text-[0.95rem]">
            <strong>{trasfondoPorId.get(p.trasfondo)!.rasgo.nombre}.</strong> {trasfondoPorId.get(p.trasfondo)!.rasgo.texto}
          </p>
        )}
      </section>

      {clase && (
        <section className="space-y-2">
          <Subtitulo Icono={Star} familia="turquesa">
            <Termino id="habilidad">Habilidades</Termino>
          </Subtitulo>
          <Contador actual={elegidas.length} total={total} texto={`Elige ${clase.habilidades.elige} de tu clase${extraRaza ? ` y ${extraRaza} cualquiera por ser ${raza?.nombre.toLowerCase()}` : ''}`} />
          <div className="carta grid gap-x-3 gap-y-0.5 p-2 sm:grid-cols-2">
            {HABILIDADES.filter((h) => opciones.includes(h.id) || fijas.includes(h.id) || extraRaza > 0).map((h) => {
              const fija = fijas.includes(h.id);
              const marcada = fija || p.habilidades.includes(h.id);
              return (
                <Casilla
                  key={h.id}
                  marcada={marcada}
                  deshabilitada={fija || (!marcada && !puedeMarcar(h.id))}
                  onChange={(v) => cambiar({ habilidades: alternar(p.habilidades, h.id, v), pericias: v ? p.pericias : p.pericias.filter((x) => x !== h.id) })}
                  nota={fija ? '(ya la tienes)' : undefined}
                >
                  <span className={`fam-${COLOR_CAR[h.caracteristica]} mr-1.5 inline-block rounded-md px-1 text-[0.68rem] font-extrabold uppercase`} style={{ background: 'var(--f-claro)', color: 'var(--f-tinta)' }}>
                    {h.caracteristica}
                  </span>
                  <strong>{h.nombre}</strong> <span className="block text-[0.82rem] leading-snug text-tinta-3">{h.ayuda}</span>
                </Casilla>
              );
            })}
          </div>
        </section>
      )}

      {maxPericias > 0 && (
        <section className="space-y-2">
          <Subtitulo Icono={Sparkles} familia="oro">
            <Termino id="pericia">Pericia</Termino>
          </Subtitulo>
          <Contador actual={p.pericias.length} total={maxPericias} texto="Elige habilidades en las que eres experto" />
          <div className="carta grid gap-x-3 gap-y-0.5 p-2 sm:grid-cols-2">
            {[...fijas, ...p.habilidades].map((h) => {
              const marcada = p.pericias.includes(h);
              return (
                <Casilla key={h} marcada={marcada} deshabilitada={!marcada && p.pericias.length >= maxPericias} onChange={(v) => cambiar({ pericias: alternar(p.pericias, h, v) })}>
                  {habilidadPorId.get(h)?.nombre}
                </Casilla>
              );
            })}
          </div>
        </section>
      )}

      {p.clase === 'guerrero' && (
        <fieldset className="space-y-2">
          <legend className="mb-2 w-full">
            <Subtitulo Icono={Swords} familia="rubi">
              Estilo de combate
            </Subtitulo>
          </legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {ESTILOS.map(([id, nombre, texto]) => (
              <label key={id} className="carta-tocable p-3 text-[0.95rem]">
                <input type="radio" name="estilo" className="mr-2" checked={p.estiloCombate === id} onChange={() => cambiar({ estiloCombate: id })} />
                <strong>{nombre}</strong> <span className="text-tinta-2">{texto}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {nIdiomas > 0 && (
        <section className="space-y-2">
          <Subtitulo Icono={Languages} familia="cielo">
            Idiomas extra ({nIdiomas})
          </Subtitulo>
          <datalist id="idiomas">
            {IDIOMAS.map((i) => (
              <option key={i} value={i} />
            ))}
          </datalist>
          <div className="grid gap-2 sm:grid-cols-2">
            {Array.from({ length: nIdiomas }, (_, i) => (
              <Campo
                key={i}
                etiqueta={`Idioma ${i + 1}`}
                list="idiomas"
                maxLength={30}
                value={p.idiomas[i] ?? ''}
                onChange={(e) => {
                  const xs = [...p.idiomas];
                  xs[i] = e.target.value;
                  cambiar({ idiomas: xs.map((x) => x ?? '') });
                }}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

/* ---------- 5. Equipo y conjuros ---------- */

function primeraFrase(s: string) {
  const m = s.match(/^.*?[.!?](\s|$)/);
  return (m ? m[0] : s).slice(0, 200);
}

export function ListaConjuros({
  titulo,
  conjuros,
  elegidos,
  fijos = [],
  max,
  alCambiar,
}: {
  titulo: React.ReactNode;
  conjuros: Conjuro[];
  elegidos: string[];
  fijos?: string[];
  max: number;
  alCambiar: (ids: string[]) => void;
}) {
  const propios = elegidos.filter((x) => !fijos.includes(x));
  return (
    <section className="space-y-2.5">
      <Subtitulo Icono={Sparkles} familia="violeta">
        {titulo}
      </Subtitulo>
      <Contador actual={propios.length} total={max} texto="Elegidos" />
      <ul className="grid items-start gap-2 sm:grid-cols-2">
        {conjuros.map((s) => {
          const fijo = fijos.includes(s.id);
          const marcado = fijo || elegidos.includes(s.id);
          return <FilaConjuro key={s.id} s={s} fijo={fijo} marcado={marcado} lleno={!marcado && propios.length >= max} marcar={(v) => alCambiar(alternar(elegidos, s.id, v))} />;
        })}
      </ul>
    </section>
  );
}

function FilaConjuro({ s, fijo, marcado, lleno, marcar }: { s: Conjuro; fijo: boolean; marcado: boolean; lleno: boolean; marcar: (v: boolean) => void }) {
  const [abierto, setAbierto] = useState(false);
  const [Icono, familia]: [Icono, Familia] = s.mecanica.tipo === 'curacion' ? [HeartPulse, 'bosque'] : s.mecanica.dano ? [Zap, 'rubi'] : [Sparkles, 'violeta'];
  return (
    <li className={`carta fam-${familia} overflow-hidden transition-colors ${marcado ? 'border-amb! bg-amb-claro!' : ''} ${lleno ? 'opacity-55' : ''}`}>
      <div className="flex items-stretch">
        <label className={`flex min-w-0 flex-1 items-center gap-2.5 py-2 pl-2.5 ${fijo || lleno ? 'cursor-not-allowed' : 'cursor-pointer'}`}>
          <input type="checkbox" className="sr-only" checked={marcado} disabled={fijo || lleno} onChange={(e) => marcar(e.target.checked)} />
          <span className={`insignia size-9 ${marcado ? 'bg-amb! text-white!' : ''}`} aria-hidden>
            {marcado ? <Check className="anim-brotar stroke-[4]" /> : <Icono />}
          </span>
          <span className="min-w-0 leading-tight">
            <strong className="block">{s.nombre}</strong>
            <span className="text-[0.8rem] text-tinta-3">
              {s.nivel ? `nivel ${s.nivel}` : 'truco'} · {s.escuela.toLowerCase()}
              {s.concentracion && (
                <>
                  {' '}
                  · <Brain className="inline size-3.5! text-violeta" /> concentración
                </>
              )}
              {fijo && <strong> · siempre preparado</strong>}
            </span>
          </span>
        </label>
        <button type="button" onClick={() => setAbierto(!abierto)} aria-expanded={abierto} aria-label={`Qué hace ${s.nombre}`} className="flex w-11 flex-none items-center justify-center text-tinta-3 hover:bg-white/70">
          <ChevronDown className={`transition-transform duration-200 ${abierto ? 'rotate-180' : ''}`} />
        </button>
      </div>
      {!abierto && <p className="px-3 pb-2 text-[0.85rem] leading-snug text-tinta-2">{primeraFrase(s.descripcion)}</p>}
      {abierto && (
        <div className="anim-aparecer space-y-1.5 border-t border-linea bg-white px-3 py-2.5 text-[0.92rem]">
          <p className="text-[0.8rem] font-bold text-tinta-3">
            {s.tiempo} · {s.alcance} · {s.duracion}
          </p>
          <p className="whitespace-pre-line text-tinta-2">{s.descripcion}</p>
        </div>
      )}
    </li>
  );
}

export function PasoEquipo({ p, cambiar }: { p: Personaje; cambiar: Cambiar }) {
  const [agregar, setAgregar] = useState('');
  const hoja = calcular(p);
  const m = hoja.magia;
  const { fijos: trucosFijos, elegibleDe } = trucosDeRaza(p);
  const trucosClase = m ? conjurosDisponibles(p.clase, 0) : [];
  const trucosRaza = elegibleDe ? CONJUROS.filter((s) => s.nivel === 0 && s.clases.includes(elegibleDe)) : [];
  const trucosElegidosClase = p.trucos.filter((t) => trucosClase.some((s) => s.id === t) && !trucosFijos.includes(t));
  const trucoDeRaza = p.trucos.filter((t) => !trucosFijos.includes(t) && !trucosElegidosClase.includes(t));
  // Alto elfo mago o inventor: el truco de raza sale de la misma lista, así que se eligen juntos.
  const compartido = trucoDeRazaEnListaDeClase(p);
  const disponibles = m ? Array.from({ length: m.nivelMax }, (_, i) => conjurosDisponibles(p.clase, i + 1)).flat() : [];

  const actualizarEquipo = (equipo: Personaje['equipo']) => cambiar({ equipo });
  const esEquipable = (id: string) => armaduraPorId.has(id);

  return (
    <div className="space-y-6">
      <section className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex-1">
            <Subtitulo Icono={Backpack} familia="brasa">
              Equipo
            </Subtitulo>
          </div>
          <Boton variante="secundario" tam="chico" onClick={() => cambiar({ equipo: equipoRecomendado(p.clase, p.trasfondo), oro: trasfondoPorId.get(p.trasfondo)?.oro ?? 0 })}>
            <RotateCcw /> Volver al recomendado
          </Boton>
        </div>
        <p className="text-[0.95rem] text-tinta-2">Es el equipo recomendado para tu clase y trasfondo. Puedes quitar o agregar cosas.</p>
        <ul className="carta divide-y divide-linea">
          {p.equipo.map((o, i) => (
            <li key={`${o.id}-${i}`} className="flex flex-wrap items-center gap-2 py-1.5 pr-1.5 pl-3.5">
              <span className="flex-1 font-bold">
                {o.cantidad > 1 && <span className="tabular-nums">{o.cantidad} × </span>}
                {o.nombre}
              </span>
              {esEquipable(o.id) && (
                <label className="pastilla fam-cielo cursor-pointer py-1">
                  <input
                    type="checkbox"
                    checked={!!o.equipado}
                    onChange={(e) => {
                      const tipo = armaduraPorId.get(o.id)!.tipo;
                      actualizarEquipo(
                        p.equipo.map((x, j) => {
                          if (j === i) return { ...x, equipado: e.target.checked };
                          // Solo una armadura y un escudo a la vez.
                          const otro = armaduraPorId.get(x.id);
                          if (e.target.checked && otro && (otro.tipo === 'escudo') === (tipo === 'escudo')) return { ...x, equipado: false };
                          return x;
                        }),
                      );
                    }}
                  />
                  <Shirt className="size-4!" /> Puesto
                </label>
              )}
              <button type="button" onClick={() => actualizarEquipo(p.equipo.filter((_, j) => j !== i))} className="redondo size-9 text-tinta-3 hover:bg-rubi-claro hover:text-rubi" aria-label={`Quitar ${o.nombre}`}>
                <X />
              </button>
            </li>
          ))}
          {p.equipo.length === 0 && <li className="px-3.5 py-2.5 text-tinta-3">Sin equipo.</li>}
        </ul>
        <div className="flex gap-2">
          <label htmlFor="agregar-objeto" className="sr-only">
            Agregar objeto
          </label>
          <select id="agregar-objeto" value={agregar} onChange={(e) => setAgregar(e.target.value)} className="campo min-w-0 flex-1">
            <option value="">Agregar objeto…</option>
            <optgroup label="Armas">
              {ARMAS.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.nombre} ({a.dano} {a.tipoDano})
                </option>
              ))}
            </optgroup>
            <optgroup label="Armaduras">
              {ARMADURAS.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.nombre} (CA {a.tipo === 'escudo' ? '+2' : a.ca})
                </option>
              ))}
            </optgroup>
            <optgroup label="Objetos">
              {OBJETOS.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.nombre}
                </option>
              ))}
            </optgroup>
          </select>
          <Boton
            variante="secundario"
            disabled={!agregar}
            onClick={() => {
              const ya = p.equipo.findIndex((o) => o.id === agregar);
              actualizarEquipo(ya >= 0 ? p.equipo.map((o, j) => (j === ya ? { ...o, cantidad: o.cantidad + 1 } : o)) : [...p.equipo, { id: agregar, nombre: nombreObjeto(agregar) ?? agregar, cantidad: 1 }]);
              setAgregar('');
            }}
          >
            Agregar
          </Boton>
        </div>
        <p className="pastilla fam-oro px-3 py-1 text-sm">
          <Coins className="size-4!" /> <Termino id="oro">Oro</Termino>: {p.oro} po
        </p>
      </section>

      {trucosFijos.length > 0 && (
        <p className="aviso fam-violeta px-3.5 py-2.5 text-[0.95rem] font-semibold">Por tu raza conoces: {trucosFijos.map((t) => conjuroPorId.get(t)?.nombre).join(', ')}.</p>
      )}
      {m && m.trucos > 0 && (
        <ListaConjuros
          titulo={
            <>
              <Termino id="truco">Trucos</Termino>
              {compartido && <span className="ml-2 font-sans text-sm font-bold text-tinta-3">({m.trucos} de tu clase + 1 extra por ser alto elfo)</span>}
            </>
          }
          conjuros={trucosClase}
          elegidos={trucosElegidosClase}
          max={m.trucos + (compartido ? 1 : 0)}
          alCambiar={(ids) => cambiar({ trucos: [...trucosFijos, ...(compartido ? [] : trucoDeRaza), ...ids] })}
        />
      )}
      {elegibleDe && !compartido && (
        <ListaConjuros
          titulo="Truco de alto elfo (lista de mago)"
          conjuros={trucosRaza.filter((s) => !trucosElegidosClase.includes(s.id))}
          elegidos={trucoDeRaza}
          max={1}
          alCambiar={(ids) => cambiar({ trucos: [...trucosFijos, ...trucosElegidosClase, ...ids] })}
        />
      )}
      {m && m.nivelMax > 0 && (
        <ListaConjuros
          titulo={p.clase === 'mago' ? 'Conjuros de tu libro' : m.preparables ? 'Conjuros preparados' : 'Conjuros conocidos'}
          conjuros={disponibles}
          elegidos={p.conjuros}
          fijos={m.siempre}
          max={conjurosAElegir(p)}
          alCambiar={(ids) => cambiar({ conjuros: [...new Set([...m.siempre, ...ids])], preparados: p.preparados.filter((x) => ids.includes(x)) })}
        />
      )}
      {p.clase === 'mago' && m && p.conjuros.length > 0 && (
        <ListaConjuros
          titulo="Preparados hoy (de tu libro)"
          conjuros={p.conjuros.map((id) => conjuroPorId.get(id)!).filter(Boolean)}
          elegidos={p.preparados}
          max={Math.min(m.preparables ?? 0, p.conjuros.length)}
          alCambiar={(ids) => cambiar({ preparados: ids })}
        />
      )}
      {!m && clasePorId.get(p.clase)?.conjuros && <p className="text-sm text-tinta-3">Tu clase empieza a lanzar conjuros en nivel {clasePorId.get(p.clase)!.conjuros!.desdeNivel}.</p>}
    </div>
  );
}

/* ---------- 6. Identidad ---------- */

function SelectorRetrato({ campanaId, p, cambiar }: { campanaId: string; p: Personaje; cambiar: Cambiar }) {
  const [imagenes, setImagenes] = useState<Imagen[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [subiendo, setSubiendo] = useState(false);
  const archivo = useRef<HTMLInputElement>(null);
  useEffect(() => {
    api<{ imagenes: Imagen[] }>(`/api/campanas/${campanaId}/imagenes`)
      .then((r) => setImagenes(r.imagenes.filter((i) => i.tipo === 'personaje')))
      .catch(() => {});
  }, [campanaId]);

  async function subir(f: File) {
    setSubiendo(true);
    setError(null);
    try {
      const nueva = await subirImagen(campanaId, f, { tipo: 'personaje', nombre: p.nombre ? `Retrato de ${p.nombre}` : undefined });
      setImagenes((xs) => [...xs, nueva]);
      cambiar({ identidad: { ...p.identidad, imagen: nueva.id } });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSubiendo(false);
    }
  }

  return (
    <section className="space-y-2">
      <h3 className="text-sm font-bold text-tinta-2">Retrato (opcional)</h3>
      <div className="flex flex-wrap items-center gap-3">
        <Retrato nombre={p.nombre || '?'} tam="lg" color="#e39a1c" clase={p.clase} imagen={p.identidad.imagen} />
        <input ref={archivo} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => e.target.files?.[0] && subir(e.target.files[0])} />
        <Boton variante="secundario" disabled={subiendo} onClick={() => archivo.current?.click()}>
          <ImagePlus /> {subiendo ? 'Subiendo…' : 'Subir retrato'}
        </Boton>
        {p.identidad.imagen && (
          <Boton variante="fantasma" onClick={() => cambiar({ identidad: { ...p.identidad, imagen: undefined } })}>
            Quitar
          </Boton>
        )}
      </div>
      {imagenes.length > 0 && (
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Retratos de la biblioteca">
          {imagenes.map((i) => (
            <button
              key={i.id}
              type="button"
              role="radio"
              aria-checked={p.identidad.imagen === i.id}
              title={i.nombre}
              onClick={() => cambiar({ identidad: { ...p.identidad, imagen: i.id } })}
              className={`overflow-hidden rounded-2xl border-[3px] ${p.identidad.imagen === i.id ? 'border-amb' : 'border-transparent'}`}
            >
              <Miniatura imagen={i} className="h-16 w-16" />
            </button>
          ))}
        </div>
      )}
      {error && <p role="alert" className="font-bold text-rubi">{error}</p>}
    </section>
  );
}

export function PasoIdentidad({ p, cambiar, campanaId }: { p: Personaje; cambiar: Cambiar; campanaId?: string }) {
  const t = trasfondoPorId.get(p.trasfondo);
  const campo = (k: 'personalidad' | 'ideal' | 'vinculo' | 'defecto', etiqueta: string) => (
    <div className="flex items-end gap-2">
      <div className="flex-1">
        <Campo etiqueta={etiqueta} maxLength={300} value={p.identidad[k]} onChange={(e) => cambiar({ identidad: { ...p.identidad, [k]: e.target.value } })} />
      </div>
      {t && (
        <Boton variante="secundario" className="min-h-12" aria-label={`Sugerir ${etiqueta.toLowerCase()}`} title="Sugerir" onClick={() => cambiar({ identidad: { ...p.identidad, [k]: alAzar(t.sugerencias[k]) } })}>
          <Dices />
        </Boton>
      )}
    </div>
  );
  return (
    <div className="space-y-4">
      <div className="flex items-end gap-2">
        <div className="flex-1">
          <Campo etiqueta="Nombre" maxLength={40} value={p.nombre} onChange={(e) => cambiar({ nombre: e.target.value })} />
        </div>
        <Boton variante="secundario" className="min-h-12" aria-label="Inventar un nombre" onClick={() => cambiar({ nombre: generarNombre(p.raza) })}>
          <Dices /> <span className="hidden sm:inline">Inventar</span>
        </Boton>
      </div>
      {campo('personalidad', 'Personalidad')}
      {campo('ideal', 'Ideal')}
      {campo('vinculo', 'Vínculo')}
      {campo('defecto', 'Defecto')}
      <label className="block">
        <span className="mb-1 block text-sm font-bold text-tinta-2">Historia corta (opcional)</span>
        <textarea
          rows={4}
          maxLength={1500}
          value={p.identidad.historia}
          onChange={(e) => cambiar({ identidad: { ...p.identidad, historia: e.target.value } })}
          className="campo"
          placeholder="¿De dónde vienes? ¿Por qué sales de aventuras?"
        />
      </label>
      {campanaId && <SelectorRetrato campanaId={campanaId} p={p} cambiar={cambiar} />}
    </div>
  );
}

/* ---------- 7. Resumen ---------- */

export function PasoResumen({ p }: { p: Personaje }) {
  const errores = validarPersonaje(p);
  return (
    <div className="space-y-4">
      {errores.length > 0 ? (
        <Aviso familia="rubi" papel="alert">
          <p className="font-extrabold">Falta corregir:</p>
          <ul className="list-disc pl-5">
            {errores.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </Aviso>
      ) : (
        <Aviso familia="bosque" Icono={PartyPopper} className="font-bold">
          ¡Todo en orden! Revisa tu hoja y cuando quieras, a la aventura.
        </Aviso>
      )}
      <Hoja p={p} />
    </div>
  );
}
