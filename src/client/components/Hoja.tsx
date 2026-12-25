import { useState, type ReactNode } from 'react';
import { urlImagen } from '../api';
import { CARS, NOMBRE_CAR, HABILIDADES, clasePorId, conjuroPorId, razaPorId, trasfondoPorId } from '../../shared/contenido';
import { calcular, conSigno, type Personaje } from '../../shared/personaje';
import { Termino } from './Termino';
import { CARAS } from '../../shared/schemas';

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

/** Un valor que se puede tocar para tirar (si hay con qué). */
function Tirable({ tirar, titulo, className = '', children }: { tirar?: () => void; titulo: string; className?: string; children: ReactNode }) {
  if (!tirar) return <span className={className}>{children}</span>;
  return (
    <button type="button" onClick={tirar} title={`Tirar ${titulo}`} aria-label={`Tirar ${titulo}`} className={`rounded px-1 tabular-nums hover:bg-amber-400 hover:text-stone-950 focus-visible:bg-amber-400 focus-visible:text-stone-950 ${className}`}>
      {children}
    </button>
  );
}

export function Retrato({ nombre, color = '#a8a29e', tam = 'md', imagen }: { nombre: string; color?: string; tam?: 'sm' | 'md' | 'lg'; imagen?: string }) {
  const [fallo, setFallo] = useState(false);
  const iniciales = nombre
    .split(/\s+/)
    .filter((w) => /^\p{L}/u.test(w))
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();
  const t = { sm: 'h-9 w-9 text-sm', md: 'h-12 w-12 text-lg', lg: 'h-16 w-16 text-2xl' }[tam];
  if (imagen && !fallo)
    return <img src={urlImagen(imagen, true)} alt="" onError={() => setFallo(true)} className={`shrink-0 rounded-full border-2 object-cover ${t}`} style={{ borderColor: color }} />;
  return (
    <span
      aria-hidden
      className={`inline-flex shrink-0 items-center justify-center rounded-full border-2 bg-stone-800 font-serif font-bold ${t}`}
      style={{ borderColor: color, color }}
    >
      {iniciales || '?'}
    </span>
  );
}

export function BarraVida({ pv, max, temp = 0 }: { pv: number; max: number; temp?: number }) {
  const pct = max ? Math.max(0, Math.min(100, (pv / max) * 100)) : 0;
  const color = pct > 50 ? 'bg-green-500' : pct > 25 ? 'bg-amber-500' : 'bg-red-500';
  return (
    <div>
      <div className="h-2.5 overflow-hidden rounded-full bg-stone-700" role="meter" aria-valuemin={0} aria-valuemax={max} aria-valuenow={pv} aria-label="Puntos de golpe">
        <div className={`h-full ${color} transition-all`} style={{ width: `${pct}%` }} />
      </div>
      <div className="mt-0.5 text-xs text-stone-300 tabular-nums">
        {pv}/{max} PG{temp ? ` (+${temp} temp.)` : ''}
      </div>
    </div>
  );
}

function Seccion({ titulo, children }: { titulo: ReactNode; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h3 className="border-b border-stone-700 pb-1 font-serif text-lg text-amber-200">{titulo}</h3>
      {children}
    </section>
  );
}

function Dato({ etiqueta, valor, tirar, titulo }: { etiqueta: ReactNode; valor: ReactNode; tirar?: () => void; titulo?: string }) {
  return (
    <div className="rounded-xl border border-stone-700/80 bg-stone-900/80 px-1.5 py-1.5 text-center shadow-[0_1px_0_rgb(255_240_220/0.04)_inset]">
      <div className="truncate text-xs text-stone-400">{etiqueta}</div>
      <div className="text-xl font-extrabold whitespace-nowrap tabular-nums">
        <Tirable tirar={tirar} titulo={titulo ?? ''}>
          {valor}
        </Tirable>
      </div>
    </div>
  );
}

/** Hoja de personaje calculada. `compacta` para la vista en vivo del asistente. */
export function Hoja({ p, compacta = false, tirar }: { p: Personaje; compacta?: boolean; tirar?: TirarDesdeHoja }) {
  const h = calcular(p);
  const raza = razaPorId.get(p.raza);
  const sub = raza?.subrazas?.find((s) => s.id === p.subraza);
  const clase = clasePorId.get(p.clase);
  const trasfondo = trasfondoPorId.get(p.trasfondo);
  const pv = p.estado?.pv ?? h.pvMax;

  return (
    <div className="@container space-y-4 text-stone-100">
      <header className="flex items-center gap-3">
        <Retrato nombre={p.nombre || '?'} tam="lg" color="#fbbf24" imagen={p.identidad.imagen} />
        <div className="min-w-0">
          <h2 className="truncate font-serif text-2xl text-amber-200">{p.nombre || 'Sin nombre'}</h2>
          <p className="text-sm text-stone-300">
            {[sub?.nombre ?? raza?.nombre, clase && `${clase.nombre} nivel ${p.nivel}`, trasfondo?.nombre].filter(Boolean).join(' · ') || 'Elige raza y clase'}
          </p>
          {p.estado?.inspirado && (
            <p className="mt-1 inline-block rounded-full border border-amber-400/70 bg-amber-950/40 px-2 py-0.5 text-xs text-amber-200">
              ✨ Tienes inspiración: úsala en una tirada del DM para tener ventaja
            </p>
          )}
          {p.estado?.concentracion && (
            <p className="mt-1 ml-1 inline-block rounded-full border border-violet-400/70 bg-violet-950/40 px-2 py-0.5 text-xs text-violet-200">
              🧠 Concentrado en {conjuroPorId.get(p.estado.concentracion)?.nombre ?? p.estado.concentracion}: si te pegan, tiras para no perderlo
            </p>
          )}
        </div>
      </header>

      <div className="grid grid-cols-3 gap-2 @lg:grid-cols-6">
        <Dato etiqueta={<Termino id="ca">CA</Termino>} valor={h.ca} />
        <Dato etiqueta={<Termino id="pg">PG</Termino>} valor={`${pv}/${h.pvMax}`} />
        <Dato etiqueta={<Termino id="competencia">Compet.</Termino>} valor={conSigno(h.competencia)} />
        <Dato etiqueta={<Termino id="iniciativa">Inicia.</Termino>} valor={conSigno(h.iniciativa)} titulo="iniciativa" tirar={tirar && (() => tirar('Iniciativa', h.iniciativa))} />
        <Dato etiqueta="Velocidad" valor={`${h.velocidad} m`} />
        <Dato etiqueta={<Termino id="dado-de-golpe">Dado G.</Termino>} valor={`${p.nivel}d${h.dadoGolpe}`} />
      </div>
      <p className="text-xs text-stone-400">CA: {h.caDetalle}</p>
      {tirar && <p className="rounded-xl bg-stone-900 px-3 py-1.5 text-xs text-stone-300">🎲 Toca un bono (habilidad, salvación, iniciativa o ataque) para tirarlo. Son tiros libres: lo que cuenta en la historia lo pide el DM.</p>}

      <Seccion titulo={<Termino id="caracteristicas">Características</Termino>}>
        <div className="grid grid-cols-3 gap-2 @lg:grid-cols-6">
          {CARS.map((c) => (
            <div key={c} className="rounded-xl border border-stone-700 bg-stone-900 p-1.5 text-center">
              <div className="text-xs uppercase text-stone-400">
                <Termino id={c}>{c}</Termino>
              </div>
              <div className="text-2xl font-bold tabular-nums">{conSigno(h.mods[c])}</div>
              <div className="text-xs text-stone-400 tabular-nums">{h.puntuaciones[c]}</div>
              <div className={`mt-1 text-xs ${h.salvaciones[c].competente ? 'text-amber-300' : 'text-stone-400'}`} title={`Salvación de ${NOMBRE_CAR[c]}`}>
                salv.{' '}
                <Tirable titulo={`salvación de ${NOMBRE_CAR[c]}`} tirar={tirar && (() => tirar(`Salvación de ${NOMBRE_CAR[c]}`, h.salvaciones[c].bono))}>
                  {conSigno(h.salvaciones[c].bono)}
                </Tirable>
              </div>
            </div>
          ))}
        </div>
      </Seccion>

      <Seccion titulo={<Termino id="habilidad">Habilidades</Termino>}>
        <ul className={`grid gap-x-4 gap-y-0.5 text-sm ${compacta ? 'grid-cols-1' : '@md:grid-cols-2'}`}>
          {HABILIDADES.map((s) => {
            const x = h.habilidades[s.id];
            return (
              <li key={s.id} className={`flex justify-between ${x.competente ? 'text-stone-100' : 'text-stone-400'}`} title={s.ayuda}>
                <span>
                  {x.pericia ? '◆ ' : x.competente ? '● ' : '○ '}
                  {s.nombre} <span className="text-xs text-stone-400">({s.caracteristica})</span>
                </span>
                <Tirable titulo={s.nombre} tirar={tirar && (() => tirar(s.nombre, x.bono))}>
                  {conSigno(x.bono)}
                </Tirable>
              </li>
            );
          })}
        </ul>
        <p className="text-xs text-stone-400">● competente · ◆ pericia · Percepción pasiva {h.percepcionPasiva}</p>
      </Seccion>

      {h.ataques.length > 0 && (
        <Seccion titulo="Ataques">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-stone-400">
              <tr>
                <th className="font-normal">Arma</th>
                <th className="font-normal">Ataque</th>
                <th className="font-normal">Daño</th>
              </tr>
            </thead>
            <tbody>
              {h.ataques.map((a) => (
                <tr key={a.id} className="border-t border-stone-800">
                  <td className="py-1">
                    {a.nombre}
                    {!a.competente && <span className="ml-1 text-xs text-red-300">(sin competencia)</span>}
                  </td>
                  <td className="tabular-nums">
                    <Tirable titulo={`ataque con ${a.nombre}`} tirar={tirar && (() => tirar(a.nombre, a.bono))}>
                      {conSigno(a.bono)}
                    </Tirable>
                  </td>
                  <td className="tabular-nums">
                    {(() => {
                      const f = tirar ? leerFormula(a.dano) : null;
                      return (
                        <Tirable titulo={`daño de ${a.nombre}`} tirar={f ? () => tirar!(`Daño de ${a.nombre}`, f.modificador, f) : undefined}>
                          {a.dano}
                        </Tirable>
                      );
                    })()}{' '}
                    {a.tipoDano}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Seccion>
      )}

      {h.magia && (
        <Seccion titulo={<Termino id="conjuro">Magia</Termino>}>
          <div className="grid grid-cols-3 gap-2">
            <Dato etiqueta="Característica" valor={h.magia.caracteristica.toUpperCase()} />
            <Dato etiqueta={<Termino id="cd-conjuros">CD</Termino>} valor={h.magia.cd} />
            <Dato etiqueta={<Termino id="ataque-conjuro">Ataque</Termino>} valor={conSigno(h.magia.ataque)} />
          </div>
          <p className="text-sm text-stone-300">
            <Termino id="espacio-conjuro">Espacios</Termino>:{' '}
            {h.magia.espacios.map((n, i) => (n ? `${n} de nivel ${i + 1}` : null)).filter(Boolean).join(', ') || 'ninguno aún'}
          </p>
          {p.trucos.length > 0 && (
            <p className="text-sm">
              <span className="text-stone-400">
                <Termino id="truco">Trucos</Termino>:
              </span>{' '}
              {p.trucos.map((t) => conjuroPorId.get(t)?.nombre ?? t).join(', ')}
            </p>
          )}
          {p.conjuros.length > 0 && (
            <p className="text-sm">
              <span className="text-stone-400">{p.clase === 'mago' ? 'Libro' : 'Conjuros'}:</span>{' '}
              {p.conjuros.map((t) => conjuroPorId.get(t)?.nombre ?? t).join(', ')}
            </p>
          )}
          {p.preparados.length > 0 && (
            <p className="text-sm">
              <span className="text-stone-400">Preparados:</span> {p.preparados.map((t) => conjuroPorId.get(t)?.nombre ?? t).join(', ')}
            </p>
          )}
        </Seccion>
      )}

      {!compacta && (
        <>
          <Seccion titulo="Rasgos">
            <ul className="space-y-2 text-sm">
              {h.rasgos.map((r, i) => (
                <li key={i}>
                  <strong className="text-stone-100">{r.nombre}</strong> <span className="text-xs text-stone-400">({r.origen})</span>
                  <p className="text-stone-300">{r.texto}</p>
                </li>
              ))}
            </ul>
          </Seccion>
          <Seccion titulo="Equipo">
            <ul className="text-sm">
              {p.equipo.map((o, i) => (
                <li key={i}>
                  {o.cantidad > 1 ? `${o.cantidad} × ` : ''}
                  {o.nombre}
                  {o.equipado && <span className="ml-1 text-xs text-amber-300">(equipado)</span>}
                </li>
              ))}
            </ul>
            <p className="text-sm">
              <Termino id="oro">Oro</Termino>: {p.oro} po
            </p>
          </Seccion>
          <Seccion titulo="Competencias e idiomas">
            <p className="text-sm text-stone-300">
              {[...h.competencias.armaduras, ...h.competencias.armas, ...h.competencias.herramientas].join(', ') || 'Ninguna'}
            </p>
            <p className="text-sm text-stone-300">Idiomas: {h.competencias.idiomas.join(', ')}</p>
          </Seccion>
          {(p.identidad.personalidad || p.identidad.historia) && (
            <Seccion titulo="Identidad">
              <dl className="space-y-1 text-sm">
                {(['personalidad', 'ideal', 'vinculo', 'defecto', 'historia'] as const).map((k) =>
                  p.identidad[k] ? (
                    <div key={k}>
                      <dt className="inline text-stone-400">{{ personalidad: 'Personalidad', ideal: 'Ideal', vinculo: 'Vínculo', defecto: 'Defecto', historia: 'Historia' }[k]}: </dt>
                      <dd className="inline text-stone-200">{p.identidad[k]}</dd>
                    </div>
                  ) : null,
                )}
              </dl>
            </Seccion>
          )}
        </>
      )}
    </div>
  );
}
