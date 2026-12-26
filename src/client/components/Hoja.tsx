import { type ReactNode } from 'react';
import { BookOpen, Brain, Check, ChevronDown, Dices, Drama, Dumbbell, Footprints, GraduationCap, Heart, HeartPulse, Languages, Package, ScrollText, Shield, Sparkles, Star, Sword, Zap } from 'lucide-react';
import { CARS, NOMBRE_CAR, HABILIDADES, clasePorId, conjuroPorId, razaPorId, trasfondoPorId } from '../../shared/contenido';
import { calcular, conSigno, type Personaje } from '../../shared/personaje';
import { CARAS } from '../../shared/schemas';
import { COLOR_CAR, type Familia, type Icono } from '../iconos';
import { Condicion } from './Grupo';
import { BarraVida, Retrato } from './Medalla';
import { Termino } from './Termino';

export { BarraVida, Retrato } from './Medalla';

/** Tirar desde la hoja: etiqueta («Sigilo»), bono y, para el daño, la fórmula. */
export type TirarDesdeHoja = (etiqueta: string, modificador: number, dados?: { cantidad: number; caras: number }) => void;

/** «1d8+3» → { cantidad: 1, caras: 8, modificador: 3 }, solo con dados que existen en la mesa. */
export function leerFormula(f: string) {
  const m = f.replace(/\s+/g, '').replace(/−/g, '-').match(/^(\d+)d(\d+)([+-]\d+)?$/i);
  if (!m) return null;
  const caras = Number(m[2]);
  if (!(CARAS as readonly number[]).includes(caras)) return null;
  return { cantidad: Number(m[1]), caras, modificador: Number(m[3] ?? 0) };
}

/** Un número que se puede tocar para tirar (si hay con qué). Lo que se tira siempre es violeta, como los dados. */
function Tirable({ tirar, titulo, className = '', children }: { tirar?: () => void; titulo: string; className?: string; children: ReactNode }) {
  if (!tirar) return <span className={`font-extrabold tabular-nums ${className}`}>{children}</span>;
  return (
    <button
      type="button"
      onClick={tirar}
      title={`Tirar ${titulo}`}
      aria-label={`Tirar ${titulo}`}
      className={`inline-flex min-h-8 min-w-11 cursor-pointer items-center justify-center gap-1 rounded-[0.7rem] bg-violeta-claro px-2 font-extrabold text-violeta-tinta tabular-nums shadow-[0_2px_0_#cbbcf0] transition-[transform,box-shadow,background-color,color] hover:bg-violeta hover:text-white active:translate-y-0.5 active:shadow-none ${className}`}
    >
      {children}
    </button>
  );
}

function Seccion({ titulo, Icono, familia, children, extra }: { titulo: ReactNode; Icono: Icono; familia: Familia; children: ReactNode; extra?: ReactNode }) {
  return (
    <section className={`fam-${familia} space-y-2.5`}>
      <h3 className="flex items-center gap-2.5" style={{ color: 'var(--f-tinta)' }}>
        <span className="insignia" aria-hidden>
          <Icono />
        </span>
        <span className="titulo lanza flex-1 text-[1.4rem]">{titulo}</span>
        {extra}
      </h3>
      {children}
    </section>
  );
}

/** Lo que se consulta de vez en cuando: cerrado hasta que se toca. */
export function Plegable({ titulo, Icono, familia, nota, children, abierto }: { titulo: ReactNode; Icono: Icono; familia: Familia; nota?: ReactNode; children: ReactNode; abierto?: boolean }) {
  return (
    <details className={`carta fam-${familia} group overflow-hidden`} open={abierto}>
      <summary className="flex cursor-pointer list-none items-center gap-2.5 px-3 py-2.5 font-extrabold [&::-webkit-details-marker]:hidden">
        <span className="insignia" aria-hidden>
          <Icono />
        </span>
        <span className="min-w-0 flex-1">{titulo}</span>
        {nota && <span className="text-sm font-bold text-tinta-3">{nota}</span>}
        <ChevronDown className="text-tinta-3 transition-transform duration-200 group-open:rotate-180" aria-hidden />
      </summary>
      <div className="border-t border-linea px-3 py-3">{children}</div>
    </details>
  );
}

function Dato({ etiqueta, valor, Icono, familia, tirar, titulo }: { etiqueta: ReactNode; valor: ReactNode; Icono: Icono; familia: Familia; tirar?: () => void; titulo?: string }) {
  return (
    <div className={`carta fam-${familia} flex flex-col items-center gap-0.5 px-1 py-2 text-center`}>
      <Icono className="size-5!" style={{ color: 'var(--f)' }} aria-hidden />
      <div className="text-[1.35rem] leading-tight font-extrabold whitespace-nowrap tabular-nums">
        <Tirable tirar={tirar} titulo={titulo ?? ''}>
          {valor}
        </Tirable>
      </div>
      <div className="max-w-full truncate text-xs font-bold text-tinta-3">{etiqueta}</div>
    </div>
  );
}

/** Hoja de personaje calculada. `compacta` para la vista en vivo del asistente. */
export function Hoja({ p, compacta = false, tirar, color = '#e39a1c' }: { p: Personaje; compacta?: boolean; tirar?: TirarDesdeHoja; color?: string }) {
  const h = calcular(p);
  const raza = razaPorId.get(p.raza);
  const sub = raza?.subrazas?.find((s) => s.id === p.subraza);
  const clase = clasePorId.get(p.clase);
  const trasfondo = trasfondoPorId.get(p.trasfondo);
  const pv = p.estado?.pv ?? h.pvMax;
  const fuertes = HABILIDADES.filter((s) => h.habilidades[s.id].competente);
  const demas = HABILIDADES.filter((s) => !h.habilidades[s.id].competente);

  const habilidad = (s: (typeof HABILIDADES)[number]) => {
    const x = h.habilidades[s.id];
    return (
      <li key={s.id} className={`fam-${COLOR_CAR[s.caracteristica]} flex min-h-9 items-center gap-2`} title={s.ayuda}>
        <span className="w-9 flex-none rounded-md text-center text-[0.68rem] font-extrabold uppercase" style={{ background: 'var(--f-claro)', color: 'var(--f-tinta)' }}>
          {s.caracteristica}
        </span>
        <span className={`min-w-0 flex-1 truncate ${x.competente ? 'font-extrabold' : 'text-tinta-2'}`}>
          {s.nombre} {x.pericia && <Star className="inline size-3.5! fill-oro text-[#c98a12]" aria-label="pericia" />}
        </span>
        <Tirable titulo={s.nombre} tirar={tirar && (() => tirar(s.nombre, x.bono))}>
          {conSigno(x.bono)}
        </Tirable>
      </li>
    );
  };

  return (
    <div className="@container space-y-6">
      <header className="space-y-3">
        <div className="flex items-center gap-3.5">
          <Retrato nombre={p.nombre || '?'} tam="lg" color={color} imagen={p.identidad.imagen} clase={p.clase} />
          <div className="min-w-0">
            <h2 className="titulo text-[2rem]">{p.nombre || 'Sin nombre'}</h2>
            <p className="font-semibold text-tinta-2">
              {[sub?.nombre ?? raza?.nombre, clase && `${clase.nombre} nivel ${p.nivel}`, trasfondo?.nombre].filter(Boolean).join(' · ') || 'Elige raza y clase'}
            </p>
          </div>
        </div>
        {(p.estado?.inspirado || p.estado?.concentracion || !!p.estado?.condiciones.length) && (
          <div className="flex flex-wrap gap-1.5">
            {p.estado?.inspirado && (
              <span className="pastilla fam-oro">
                <Sparkles className="size-3.5!" /> Inspiración: úsala en una tirada del DM
              </span>
            )}
            {p.estado?.concentracion && (
              <span className="pastilla fam-violeta" title="Si te pegan, tiras para no perderlo">
                <Brain className="size-3.5!" /> Concentrado en {conjuroPorId.get(p.estado.concentracion)?.nombre ?? p.estado.concentracion}
              </span>
            )}
            {p.estado?.condiciones.map((c) => (
              <Condicion key={c} id={c} />
            ))}
          </div>
        )}
        <div className="carta fam-rubi flex items-center gap-3 px-3 py-2.5">
          <Heart className="size-7! fill-rubi text-rubi" aria-hidden />
          <div className="min-w-0 flex-1">
            <div className="text-xs font-bold text-tinta-3">
              <Termino id="pg">Puntos de golpe</Termino>
            </div>
            <BarraVida pv={pv} max={h.pvMax} temp={p.estado?.pvTemp} />
          </div>
        </div>
        <div className="grid grid-cols-6 gap-2 *:col-span-2 @lg:grid-cols-5 @lg:*:col-span-1 @max-lg:*:nth-[n+4]:col-span-3">
          <Dato Icono={Shield} familia="cielo" etiqueta={<Termino id="ca">CA</Termino>} valor={h.ca} />
          <Dato Icono={Zap} familia="brasa" etiqueta={<Termino id="iniciativa">Iniciativa</Termino>} valor={conSigno(h.iniciativa)} titulo="iniciativa" tirar={tirar && (() => tirar('Iniciativa', h.iniciativa))} />
          <Dato Icono={Footprints} familia="turquesa" etiqueta="Velocidad" valor={`${h.velocidad} m`} />
          <Dato Icono={GraduationCap} familia="violeta" etiqueta={<Termino id="competencia">Competencia</Termino>} valor={conSigno(h.competencia)} />
          <Dato Icono={HeartPulse} familia="bosque" etiqueta={<Termino id="dado-de-golpe">Dado de golpe</Termino>} valor={`${p.nivel}d${h.dadoGolpe}`} />
        </div>
        <p className="text-xs text-tinta-3">CA: {h.caDetalle}</p>
        {tirar && (
          <p className="aviso fam-violeta flex items-center gap-2 px-3 py-2 text-sm font-semibold">
            <Dices /> Toca cualquier número violeta para tirarlo. Son tiros libres: los de la historia los pide el DM.
          </p>
        )}
      </header>

      <Seccion titulo={<Termino id="caracteristicas">Características</Termino>} Icono={Dumbbell} familia="brasa">
        <div className="grid grid-cols-3 gap-2 @lg:grid-cols-6">
          {CARS.map((c) => (
            <div key={c} className={`carta fam-${COLOR_CAR[c]} overflow-hidden text-center`}>
              <div className="py-0.5 text-xs font-extrabold tracking-wide text-white uppercase" style={{ background: 'var(--f)' }}>
                <Termino id={c}>{c}</Termino>
              </div>
              <div className="px-1 pt-1.5 pb-2">
                <div className="text-[1.6rem] leading-none font-extrabold tabular-nums">
                  <Tirable titulo={NOMBRE_CAR[c]} tirar={tirar && (() => tirar(NOMBRE_CAR[c], h.mods[c]))} className={tirar ? 'min-h-10 w-full text-2xl' : ''}>
                    {conSigno(h.mods[c])}
                  </Tirable>
                </div>
                <div className="mt-1 text-xs font-bold text-tinta-3 tabular-nums">{h.puntuaciones[c]}</div>
                <div className="mt-1.5 border-t border-linea pt-1.5 text-[0.7rem] font-bold text-tinta-3" title={`Salvación de ${NOMBRE_CAR[c]}`}>
                  <span className="mb-0.5 flex items-center justify-center gap-0.5">
                    Salvación {h.salvaciones[c].competente && <Check className="size-3! stroke-[4] text-bosque" aria-label="competente" />}
                  </span>
                  <Tirable titulo={`salvación de ${NOMBRE_CAR[c]}`} tirar={tirar && (() => tirar(`Salvación de ${NOMBRE_CAR[c]}`, h.salvaciones[c].bono))} className="text-sm">
                    {conSigno(h.salvaciones[c].bono)}
                  </Tirable>
                </div>
              </div>
            </div>
          ))}
        </div>
      </Seccion>

      {h.ataques.length > 0 && (
        <Seccion titulo="Ataques" Icono={Sword} familia="rubi">
          <ul className="space-y-2">
            {h.ataques.map((a) => {
              const f = tirar ? leerFormula(a.dano) : null;
              return (
                <li key={a.id} className="carta flex flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-2">
                  <span className="min-w-0 flex-1 basis-28 leading-tight">
                    <strong>{a.nombre}</strong>
                    <span className="block text-xs text-tinta-3">
                      {a.tipoDano}
                      {!a.competente && <span className="text-rubi"> · sin competencia</span>}
                    </span>
                  </span>
                  <span className="flex items-center gap-1.5 text-xs font-bold text-tinta-3">
                    Pegar
                    <Tirable titulo={`ataque con ${a.nombre}`} tirar={tirar && (() => tirar(a.nombre, a.bono))} className="text-base">
                      {conSigno(a.bono)}
                    </Tirable>
                  </span>
                  <span className="flex items-center gap-1.5 text-xs font-bold text-tinta-3">
                    Daño
                    <Tirable titulo={`daño de ${a.nombre}`} tirar={f ? () => tirar!(`Daño de ${a.nombre}`, f.modificador, f) : undefined} className="text-base">
                      {a.dano}
                    </Tirable>
                  </span>
                </li>
              );
            })}
          </ul>
        </Seccion>
      )}

      <Seccion titulo={<Termino id="habilidad">Habilidades</Termino>} Icono={Star} familia="turquesa">
        {fuertes.length > 0 && (
          <div className="carta px-3 py-2">
            <p className="mb-1 text-sm font-extrabold text-turquesa-tinta">Lo que mejor haces</p>
            <ul className={`grid gap-x-5 gap-y-1 text-[0.95rem] ${compacta ? '' : '@md:grid-cols-2'}`}>{fuertes.map(habilidad)}</ul>
          </div>
        )}
        <div className="carta px-3 py-2">
          <p className="mb-1 text-sm font-extrabold text-tinta-3">Lo demás</p>
          <ul className={`grid gap-x-5 gap-y-1 text-[0.95rem] ${compacta ? '' : '@md:grid-cols-2'}`}>{demas.map(habilidad)}</ul>
        </div>
        <p className="text-xs text-tinta-3">
          <Star className="inline size-3! fill-oro text-[#c98a12]" /> pericia: cuenta doble. Percepción pasiva {h.percepcionPasiva}: lo que notas sin buscar.
        </p>
      </Seccion>

      {h.magia && (
        <Seccion titulo={<Termino id="conjuro">Magia</Termino>} Icono={Sparkles} familia="violeta">
          <div className="grid grid-cols-3 gap-2">
            <Dato Icono={Brain} familia="violeta" etiqueta="Característica" valor={h.magia.caracteristica.toUpperCase()} />
            <Dato Icono={Shield} familia="violeta" etiqueta={<Termino id="cd-conjuros">CD</Termino>} valor={h.magia.cd} />
            <Dato Icono={Zap} familia="violeta" etiqueta={<Termino id="ataque-conjuro">Ataque</Termino>} valor={conSigno(h.magia.ataque)} titulo="ataque de conjuro" tirar={tirar && (() => tirar('Ataque de conjuro', h.magia!.ataque))} />
          </div>
          <div className="carta space-y-1.5 px-3 py-2.5 text-[0.95rem]">
            <p>
              <strong>
                <Termino id="espacio-conjuro">Espacios</Termino>:
              </strong>{' '}
              {h.magia.espacios.map((n, i) => (n ? `${n} de nivel ${i + 1}` : null)).filter(Boolean).join(', ') || 'ninguno aún'}
            </p>
            {p.trucos.length > 0 && (
              <p>
                <strong>
                  <Termino id="truco">Trucos</Termino>:
                </strong>{' '}
                {p.trucos.map((t) => conjuroPorId.get(t)?.nombre ?? t).join(', ')}
              </p>
            )}
            {p.conjuros.length > 0 && (
              <p>
                <strong>{p.clase === 'mago' ? 'Libro' : 'Conjuros'}:</strong> {p.conjuros.map((t) => conjuroPorId.get(t)?.nombre ?? t).join(', ')}
              </p>
            )}
            {p.preparados.length > 0 && (
              <p>
                <strong>Preparados:</strong> {p.preparados.map((t) => conjuroPorId.get(t)?.nombre ?? t).join(', ')}
              </p>
            )}
          </div>
        </Seccion>
      )}

      {!compacta && (
        <div className="space-y-2.5">
          <Plegable titulo="Rasgos y talentos" Icono={ScrollText} familia="oro" nota={h.rasgos.length}>
            <ul className="space-y-3 text-[0.95rem]">
              {h.rasgos.map((r, i) => (
                <li key={i}>
                  <strong>{r.nombre}</strong> <span className="text-xs font-bold text-tinta-3">{r.origen}</span>
                  <p className="text-tinta-2">{r.texto}</p>
                </li>
              ))}
            </ul>
          </Plegable>
          <Plegable titulo="Equipo" Icono={Package} familia="brasa" nota={`${p.oro} po`}>
            <ul className="space-y-0.5 text-[0.95rem]">
              {p.equipo.map((o, i) => (
                <li key={i}>
                  {o.cantidad > 1 ? `${o.cantidad} × ` : ''}
                  {o.nombre}
                  {o.equipado && <span className="pastilla fam-cielo ml-1.5">puesto</span>}
                </li>
              ))}
            </ul>
          </Plegable>
          <Plegable titulo="Competencias e idiomas" Icono={Languages} familia="cielo">
            <p className="text-[0.95rem] text-tinta-2">{[...h.competencias.armaduras, ...h.competencias.armas, ...h.competencias.herramientas].join(', ') || 'Ninguna'}</p>
            <p className="mt-1.5 text-[0.95rem] text-tinta-2">
              <strong className="text-tinta">Idiomas:</strong> {h.competencias.idiomas.join(', ')}
            </p>
          </Plegable>
          {(p.identidad.personalidad || p.identidad.historia) && (
            <Plegable titulo="Quién es" Icono={p.identidad.historia ? BookOpen : Drama} familia="rosa">
              <dl className="space-y-2 text-[0.95rem]">
                {(['personalidad', 'ideal', 'vinculo', 'defecto', 'historia'] as const).map((k) =>
                  p.identidad[k] ? (
                    <div key={k}>
                      <dt className="text-xs font-extrabold text-rosa-tinta">{{ personalidad: 'Personalidad', ideal: 'Ideal', vinculo: 'Vínculo', defecto: 'Defecto', historia: 'Historia' }[k]}</dt>
                      <dd className="text-tinta-2">{p.identidad[k]}</dd>
                    </div>
                  ) : null,
                )}
              </dl>
            </Plegable>
          )}
        </div>
      )}
    </div>
  );
}
