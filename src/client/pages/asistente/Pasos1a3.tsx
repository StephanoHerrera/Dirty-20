import { useState } from 'react';
import { CARS, CLASES, NOMBRE_CAR, RAZAS, clasePorId, razaPorId, type Car } from '../../../shared/contenido';
import {
  COSTO_COMPRA,
  PUNTOS_COMPRA,
  VALORES_ESTANDAR,
  acomodar,
  costoCompra,
  conSigno,
  modificador,
  puntuacionesFinales,
  type Personaje,
} from '../../../shared/personaje';
import type { TiradaCaracteristica } from '../../../shared/types';
import { api } from '../../api';
import { Boton } from '../../ui';
import { Termino } from '../../components/Termino';
import { DIFICULTAD, TarjetaOpcion, Tarjetas, alternar, type Cambiar } from './comun';

const bonosTexto = (b: Partial<Record<Car, number>>) =>
  Object.entries(b)
    .map(([c, n]) => `+${n} ${c.toUpperCase()}`)
    .join(', ');

/* ---------- 1. Raza ---------- */

export function PasoRaza({ p, cambiar }: { p: Personaje; cambiar: Cambiar }) {
  const raza = razaPorId.get(p.raza);
  return (
    <div className="space-y-5">
      <p className="text-stone-300">Tu raza define tu aspecto, algunos talentos naturales y bonos a tus características.</p>
      <Tarjetas>
        {RAZAS.map((r) => (
          <TarjetaOpcion
            key={r.id}
            titulo={r.nombre}
            elegida={p.raza === r.id}
            onClick={() =>
              cambiar((x) => ({
                raza: r.id,
                subraza: r.subrazas?.length === 1 ? r.subrazas[0].id : undefined,
                linaje: undefined,
                bonosElegidos: [],
                trucos: x.trucos.filter((t) => t !== 'taumaturgia' || r.trucos?.includes(t)),
              }))
            }
          >
            <span className="text-sm text-stone-300">{r.resumen}</span>
            <span className="text-xs text-amber-300">
              {bonosTexto(r.bonos)}
              {r.bonosElegibles ? ` y +1 a otras dos` : ''}
              {r.subrazas?.[0] ? ` (${r.subrazas[0].nombre}: ${bonosTexto(r.subrazas[0].bonos)})` : ''}
            </span>
          </TarjetaOpcion>
        ))}
      </Tarjetas>

      {raza && (
        <section className="space-y-3 rounded-xl border border-stone-700 p-4">
          <h3 className="font-serif text-xl text-amber-200">{raza.nombre}</h3>
          {raza.subrazas && raza.subrazas.length > 1 && (
            <fieldset className="flex flex-wrap gap-2">
              <legend className="mb-1 text-sm text-stone-300">Subraza</legend>
              {raza.subrazas.map((s) => (
                <Boton key={s.id} variante={p.subraza === s.id ? 'primario' : 'secundario'} onClick={() => cambiar({ subraza: s.id })}>
                  {s.nombre}
                </Boton>
              ))}
            </fieldset>
          )}
          {raza.linajes && (
            <label className="block">
              <span className="mb-1 block text-sm text-stone-300">Linaje dracónico (decide tu aliento y tu resistencia)</span>
              <select
                value={p.linaje ?? ''}
                onChange={(e) => cambiar({ linaje: e.target.value || undefined })}
                className="w-full rounded-xl border border-stone-600 bg-stone-950/60 focus:border-amber-400 px-3 py-2"
              >
                <option value="">Elige un dragón…</option>
                {raza.linajes.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.nombre}: {l.dano}, {l.forma}
                  </option>
                ))}
              </select>
            </label>
          )}
          {raza.bonosElegibles && (
            <fieldset>
              <legend className="mb-1 text-sm text-stone-300">Elige dos características para +1</legend>
              <div className="flex flex-wrap gap-2">
                {CARS.filter((c) => !raza.bonosElegibles!.excluye.includes(c)).map((c) => {
                  const marcada = p.bonosElegidos.includes(c);
                  return (
                    <Boton
                      key={c}
                      variante={marcada ? 'primario' : 'secundario'}
                      aria-pressed={marcada}
                      disabled={!marcada && p.bonosElegidos.length >= raza.bonosElegibles!.cantidad}
                      onClick={() => cambiar({ bonosElegidos: alternar(p.bonosElegidos, c, !marcada) })}
                    >
                      {NOMBRE_CAR[c]}
                    </Boton>
                  );
                })}
              </div>
            </fieldset>
          )}
          <ul className="space-y-1 text-sm">
            {[...raza.rasgos, ...(raza.subrazas?.find((s) => s.id === p.subraza)?.rasgos ?? [])].map((r) => (
              <li key={r.nombre}>
                <strong>{r.nombre}.</strong> <span className="text-stone-300">{r.texto}</span>
              </li>
            ))}
            <li>
              <strong>Velocidad.</strong> <span className="text-stone-300">{raza.velocidad} m</span>
            </li>
          </ul>
        </section>
      )}
    </div>
  );
}

/* ---------- 2. Clase ---------- */

export function PasoClase({ p, cambiar }: { p: Personaje; cambiar: Cambiar }) {
  const clase = clasePorId.get(p.clase);
  const linajes = razaPorId.get('draconido')?.linajes ?? [];
  return (
    <div className="space-y-5">
      <p className="text-stone-300">Tu clase es tu oficio de aventurero: cómo peleas, qué magia usas y qué haces mejor. Si es tu primera vez, prueba una «fácil».</p>
      <Tarjetas>
        {CLASES.map((c) => (
          <TarjetaOpcion
            key={c.id}
            titulo={c.nombre}
            elegida={p.clase === c.id}
            etiqueta={<span className={`rounded px-1.5 py-0.5 text-xs ${DIFICULTAD[c.dificultad].clase}`}>{DIFICULTAD[c.dificultad].texto}</span>}
            onClick={() =>
              p.clase !== c.id &&
              cambiar({ clase: c.id, habilidades: [], pericias: [], trucos: p.trucos.filter((t) => t === 'taumaturgia' && p.raza === 'tiefling'), conjuros: [], preparados: [], estiloCombate: c.id === 'guerrero' ? 'defensa' : undefined, ancestro: undefined })
            }
          >
            <span className="text-sm text-stone-300">{c.resumen}</span>
            <span className="text-xs text-stone-400">
              Dado de golpe d{c.dadoGolpe} · Principal: {NOMBRE_CAR[c.prioridad[0]]}
            </span>
          </TarjetaOpcion>
        ))}
      </Tarjetas>
      {clase && (
        <section className="space-y-3 rounded-xl border border-stone-700 p-4">
          <h3 className="font-serif text-xl text-amber-200">Cómo se juega un {clase.nombre.toLowerCase()}</h3>
          <p className="text-stone-200">{clase.comoSeJuega}</p>
          {clase.id === 'hechicero' && (
            <label className="block">
              <span className="mb-1 block text-sm text-stone-300">Tu ancestro dragón</span>
              <select value={p.ancestro ?? ''} onChange={(e) => cambiar({ ancestro: e.target.value || undefined })} className="w-full rounded-xl border border-stone-600 bg-stone-950/60 focus:border-amber-400 px-3 py-2">
                <option value="">Elige un dragón…</option>
                {linajes.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.nombre} ({l.dano})
                  </option>
                ))}
              </select>
            </label>
          )}
          <h4 className="text-sm font-semibold text-stone-300">Lo que sabes hacer en nivel 1</h4>
          <ul className="space-y-1 text-sm">
            {[...clase.rasgos.filter((r) => (r.nivel ?? 1) === 1), ...(clase.subclase.nivel === 1 ? clase.subclase.rasgos : [])].map((r) => (
              <li key={r.nombre}>
                <strong>{r.nombre}.</strong> <span className="text-stone-300">{r.texto}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/* ---------- 3. Características ---------- */

const ORDEN_DEFECTO: Car[] = ['fue', 'des', 'con', 'int', 'sab', 'car'];

export function PasoCaracteristicas({
  p,
  cambiar,
  tiradas,
  setTiradas,
}: {
  p: Personaje;
  cambiar: Cambiar;
  tiradas: TiradaCaracteristica[] | null;
  setTiradas: (t: TiradaCaracteristica[] | null) => void;
}) {
  const clase = clasePorId.get(p.clase);
  const [tirando, setTirando] = useState(false);
  const finales = puntuacionesFinales(p);
  const costo = costoCompra(p.base);
  const prioridad = clase?.prioridad ?? ORDEN_DEFECTO;
  const pool = p.metodo === 'estandar' ? VALORES_ESTANDAR : tiradas?.map((t) => t.total) ?? CARS.map((c) => p.base[c]);

  function metodo(m: Personaje['metodo']) {
    if (m === 'estandar') cambiar({ metodo: m, base: acomodar(VALORES_ESTANDAR, prioridad) });
    if (m === 'compra') cambiar({ metodo: m, base: { fue: 8, des: 8, con: 8, int: 8, sab: 8, car: 8 } });
    if (m === 'tirada') {
      setTiradas(null);
      cambiar({ metodo: m });
    }
  }

  async function tirar() {
    setTirando(true);
    try {
      const r = await api<{ tiradas: TiradaCaracteristica[] }>('/api/tirar-caracteristicas', {});
      setTiradas(r.tiradas);
      cambiar({ base: acomodar(r.tiradas.map((t) => t.total), prioridad) });
    } finally {
      setTirando(false);
    }
  }

  /** Al elegir un valor que ya usa otra característica, se intercambian. */
  function asignar(c: Car, valor: number) {
    const otra = CARS.find((x) => x !== c && p.base[x] === valor);
    cambiar({ base: { ...p.base, [c]: valor, ...(otra ? { [otra]: p.base[c] } : {}) } });
  }

  const usaPool = p.metodo === 'estandar' || (p.metodo === 'tirada' && tiradas);

  return (
    <div className="space-y-5">
      <p className="text-stone-300">
        Seis números describen a tu personaje. Lo que importa en las tiradas es el <Termino id="modificador">modificador</Termino>.
      </p>
      <div role="tablist" className="flex flex-wrap gap-2">
        {(
          [
            ['estandar', 'Valores estándar'],
            ['tirada', 'Tirar 4d6'],
            ['compra', 'Compra de 27 puntos'],
          ] as const
        ).map(([m, t]) => (
          <Boton key={m} role="tab" aria-selected={p.metodo === m} variante={p.metodo === m ? 'primario' : 'secundario'} onClick={() => metodo(m)}>
            {t}
          </Boton>
        ))}
      </div>
      <p className="text-sm text-stone-400">
        {p.metodo === 'estandar' && 'Repartes 15, 14, 13, 12, 10 y 8. Equilibrado y sin sorpresas.'}
        {p.metodo === 'tirada' && 'Tiras 4d6 seis veces y descartas el dado más bajo de cada tirada. Más emocionante, más azar.'}
        {p.metodo === 'compra' && `Todas empiezan en 8 y gastas ${PUNTOS_COMPRA} puntos (máximo 15 antes de bonos de raza).`}
      </p>

      {p.metodo === 'tirada' && (
        <div className="space-y-2">
          <Boton onClick={tirar} disabled={tirando}>
            🎲 {tiradas ? 'Volver a tirar' : 'Tirar 4d6 × 6'}
          </Boton>
          {tiradas && (
            <ul className="flex flex-wrap gap-2 text-sm">
              {tiradas.map((t, i) => {
                let quitado = false;
                return (
                  <li key={i} className="rounded-xl bg-stone-800 px-2 py-1 tabular-nums">
                    {t.dados.map((d, j) => {
                      const tachar = !quitado && d === t.descartado;
                      if (tachar) quitado = true;
                      return (
                        <span key={j} className={tachar ? 'text-stone-400 line-through' : ''}>
                          {d}{' '}
                        </span>
                      );
                    })}
                    = <strong>{t.total}</strong>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {(p.metodo !== 'tirada' || tiradas) && (
        <>
          <div className="flex flex-wrap items-center gap-3">
            {usaPool && (
              <Boton variante="secundario" disabled={!clase} onClick={() => cambiar({ base: acomodar(pool, prioridad) })}>
                ✨ Acomódalos por mí{clase ? ` (${clase.nombre})` : ''}
              </Boton>
            )}
            {p.metodo === 'compra' && (
              <span className={`text-sm ${costo !== null && costo <= PUNTOS_COMPRA ? 'text-stone-200' : 'text-red-300'}`} aria-live="polite">
                Puntos: {costo ?? '?'} / {PUNTOS_COMPRA} (te quedan {PUNTOS_COMPRA - (costo ?? 0)})
              </span>
            )}
          </div>
          <table className="w-full max-w-lg text-left">
            <thead className="text-xs text-stone-400">
              <tr>
                <th className="font-normal">Característica</th>
                <th className="font-normal">Base</th>
                <th className="font-normal">Raza</th>
                <th className="font-normal">Total</th>
                <th className="font-normal">Mod.</th>
              </tr>
            </thead>
            <tbody>
              {CARS.map((c) => {
                const bono = finales[c] - p.base[c];
                return (
                  <tr key={c} className={`border-t border-stone-800 ${clase?.prioridad[0] === c ? 'text-amber-100' : ''}`}>
                    <td className="py-1.5">
                      <Termino id={c}>{NOMBRE_CAR[c]}</Termino>
                    </td>
                    <td>
                      {usaPool ? (
                        <select
                          aria-label={`Valor de ${NOMBRE_CAR[c]}`}
                          value={p.base[c]}
                          onChange={(e) => asignar(c, Number(e.target.value))}
                          className="rounded border border-stone-600 bg-stone-900 px-2 py-1 tabular-nums"
                        >
                          {[...new Set(pool)].sort((a, b) => b - a).map((v) => (
                            <option key={v} value={v}>
                              {v}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="flex items-center gap-1">
                          <button
                            type="button"
                            aria-label={`Bajar ${NOMBRE_CAR[c]}`}
                            disabled={p.base[c] <= 8}
                            onClick={() => cambiar({ base: { ...p.base, [c]: p.base[c] - 1 } })}
                            className="h-7 w-7 rounded bg-stone-800 disabled:opacity-30"
                          >
                            −
                          </button>
                          <span className="w-6 text-center tabular-nums">{p.base[c]}</span>
                          <button
                            type="button"
                            aria-label={`Subir ${NOMBRE_CAR[c]}`}
                            disabled={p.base[c] >= 15 || (costo ?? 99) + (COSTO_COMPRA[p.base[c] + 1] - COSTO_COMPRA[p.base[c]]) > PUNTOS_COMPRA}
                            onClick={() => cambiar({ base: { ...p.base, [c]: p.base[c] + 1 } })}
                            className="h-7 w-7 rounded bg-stone-800 disabled:opacity-30"
                          >
                            +
                          </button>
                        </span>
                      )}
                    </td>
                    <td className="text-amber-300 tabular-nums">{bono ? `+${bono}` : ''}</td>
                    <td className="font-semibold tabular-nums">{finales[c]}</td>
                    <td className="font-semibold tabular-nums">{conSigno(modificador(finales[c]))}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {clase && <p className="text-sm text-stone-400">Para un {clase.nombre.toLowerCase()} lo más importante es {NOMBRE_CAR[clase.prioridad[0]]}, luego {NOMBRE_CAR[clase.prioridad[1]]}.</p>}
        </>
      )}
    </div>
  );
}
