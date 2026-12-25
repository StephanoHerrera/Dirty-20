import { useRef, useState, type FormEvent } from 'react';
import type { EstadoSala, Votacion } from '../../shared/types';
import type { PeticionTirada } from '../../shared/schemas';
import { CARAS } from '../../shared/schemas';
import { conSigno } from '../../shared/personaje';
import { PREPARABLES } from '../../shared/contenido';
import { combinarModo, influencias, type Modo, type TipoTirada } from '../../shared/condiciones';
import type { TiradaPendiente } from '../../shared/juego';
import { local } from '../api';
import { Boton } from '../ui';
import type { Respuesta } from '../useSala';

const RAPIDOS = [
  ['⚔️', 'Atacar', 'Ataco a '],
  ['✨', 'Lanzar conjuro', 'Lanzo el conjuro '],
  ['🎒', 'Usar objeto', 'Uso '],
  ['💬', 'Hablar', 'Le digo: «'],
  ['🔍', 'Investigar', 'Investigo '],
  ['🏕️', 'Descansar', 'Propongo un descanso corto'],
] as const;

const ok = async (): Promise<Respuesta> => ({ ok: true });

interface Props {
  estado: EstadoSala;
  esAnfitrion: boolean;
  tengoPersonaje: boolean;
  accion: (texto: string, ooc?: boolean) => Promise<Respuesta>;
  tirarPendiente: (id: string, inspiracion?: boolean) => Promise<Respuesta>;
  forzar: () => Promise<Respuesta>;
  reintentar: () => Promise<Respuesta>;
  iniciar: () => Promise<Respuesta>;
  tirar?: (p: PeticionTirada) => Promise<Respuesta>;
  abrirVotacion?: (pregunta: string, opciones: string[]) => Promise<Respuesta>;
  votar?: (opcion: number) => Promise<Respuesta>;
  cerrarVotacion?: (cancelar?: boolean) => Promise<Respuesta>;
  ayudar?: (id: string) => Promise<Respuesta>;
  giro?: (texto: string) => Promise<Respuesta>;
  preparado?: (objeto: string) => Promise<Respuesta>;
  tomarBotin?: (indice: number, todo?: boolean) => Promise<Respuesta>;
  saltar?: (tema?: string) => Promise<Respuesta>;
}

type Especial = 'giro' | 'preparado' | 'saltar' | null;

/**
 * Lo que el jugador tiene a la mano debajo del chat, pensado primero para el celular:
 * el aviso de a quién se espera, la votación, las sugerencias en una sola fila deslizable
 * y una línea con «más», el texto, el dado y enviar.
 */
export function BarraAcciones({
  estado,
  esAnfitrion,
  tengoPersonaje,
  accion,
  tirarPendiente,
  forzar,
  reintentar,
  iniciar,
  tirar = ok,
  abrirVotacion = ok,
  votar = ok,
  cerrarVotacion = ok,
  ayudar = ok,
  giro = ok,
  preparado = ok,
  tomarBotin = ok,
  saltar = ok,
}: Props) {
  const [especial, setEspecial] = useState<Especial>(null);
  const [verBotin, setVerBotin] = useState(false);
  const [texto, setTexto] = useState('');
  const [ooc, setOoc] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [mas, setMas] = useState(false);
  const [nuevaVotacion, setNuevaVotacion] = useState(false);
  const [caras, setCaras] = useState<number>(() => local.leer('dado-elegido', 20));
  const entrada = useRef<HTMLInputElement>(null);
  const j = estado.juego;
  const misTiradas = j.tiradasPendientes.filter((t) => t.jugadorId === estado.yo);
  const otrasTiradas = j.tiradasPendientes.filter((t) => t.jugadorId !== estado.yo);
  const yaActue = j.acciones.some((a) => a.jugadorId === estado.yo && !a.giro);
  const miPJ = estado.personajes.find((p) => p.jugadorId === estado.yo)?.personaje;
  const puedoAyudar = tengoPersonaje && !j.combate && !yaActue && (miPJ?.estado?.pv ?? 1) > 0;
  const fueraDelJuego = ooc || !tengoPersonaje;

  const jugador = (id: string) => estado.jugadores.find((x) => x.id === id);
  // Igual que el servidor: no se espera a quien está ausente ni a quien se desconectó.
  const enMesa = estado.personajes.filter((p) => !jugador(p.jugadorId)?.ausente);
  const conectados = enMesa.filter((p) => jugador(p.jugadorId)?.conectado);
  const esperados = conectados.length ? conectados : enMesa;
  const faltan = j.combate ? [] : esperados.filter((p) => !j.acciones.some((a) => a.jugadorId === p.jugadorId && !a.giro)).map((p) => jugador(p.jugadorId)?.nombre ?? '?');
  const turno = j.combate?.orden[j.combate.turno];
  const esperando = j.iniciada && j.dm === 'libre' && !estado.pausada && j.acciones.length > 0 && !j.tiradasPendientes.length;

  async function ejecutar(f: () => Promise<Respuesta>) {
    setOcupado(true);
    const r = await f();
    setError(r.ok ? null : r.error);
    setOcupado(false);
    return r.ok;
  }

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (!texto.trim()) return;
    if (await ejecutar(() => accion(texto, fueraDelJuego))) setTexto('');
  }

  function preparar(t: string) {
    setTexto(t);
    setOoc(false);
    setMas(false);
    entrada.current?.focus();
  }

  return (
    <div className="max-h-[60%] min-w-0 flex-none space-y-2 overflow-x-hidden overflow-y-auto border-t border-stone-800/80 bg-stone-950/85 px-3 py-2 shadow-[0_-10px_24px_-16px_rgb(0_0_0/0.8)] backdrop-blur">
      {/* Estado del DM: siempre arriba, para que se vea en el celular */}
      {estado.pausada && <Aviso tono="ambar">⏸️ Partida en pausa. {esAnfitrion ? 'Reanúdala desde ⚙️ Anfitrión.' : 'Esperen al anfitrión.'}</Aviso>}
      {j.dm === 'pensando' && <Aviso tono="ambar">🪶 El DM está pensando…</Aviso>}
      {j.dm === 'error' && (
        <Aviso tono="rojo">
          ⚠️ No se pudo hablar con la IA: {j.error}. No se perdió nada.{' '}
          <Boton variante="secundario" className="ml-2 py-1" disabled={ocupado} onClick={() => ejecutar(reintentar)}>
            🔄 Reintentar
          </Boton>
        </Aviso>
      )}
      {j.dm === 'sin_presupuesto' && (
        <Aviso tono="rojo">
          💸 Se alcanzó el tope de gasto mensual (US${estado.gasto.tope}). El DM queda en pausa.{' '}
          {esAnfitrion && (
            <Boton variante="secundario" className="ml-2 py-1" disabled={ocupado} onClick={() => ejecutar(reintentar)}>
              🔄 Reintentar
            </Boton>
          )}
        </Aviso>
      )}
      {!j.iniciada && (
        <Aviso tono="ambar">
          {esAnfitrion ? (
            <>
              Cuando todos tengan personaje, empiecen la aventura.{' '}
              <Boton className="ml-2 py-1" disabled={ocupado || j.dm === 'pensando'} onClick={() => ejecutar(iniciar)}>
                ⚔️ Empezar aventura
              </Boton>
            </>
          ) : (
            '⏳ Esperando a que el anfitrión empiece la aventura. Mientras, pueden platicar.'
          )}
        </Aviso>
      )}
      {esperando && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-sky-800 bg-sky-950/40 px-3 py-1.5 text-sm text-sky-100" role="status">
          <span className="min-w-0 flex-1">{faltan.length ? `⏳ El DM espera a: ${faltan.join(', ')}` : '✅ Todos listos'}</span>
          <Boton variante="secundario" className="py-1 text-sm" disabled={ocupado} onClick={() => ejecutar(forzar)}>
            ▶️ Que siga el DM
          </Boton>
        </div>
      )}
      {turno && <p className="text-sm text-stone-300">⚔️ Turno de <strong>{turno.nombre}</strong>{yaActue ? ' · ya enviaste tu acción ✅' : ''}</p>}

      {/* Votación abierta */}
      {estado.votacion && (
        <TarjetaVotacion
          v={estado.votacion}
          estado={estado}
          puedeCerrar={esAnfitrion || estado.votacion.autorId === estado.yo}
          ocupado={ocupado}
          votar={(i) => ejecutar(() => votar(i))}
          cerrar={(cancelar) => ejecutar(() => cerrarVotacion(cancelar))}
        />
      )}
      {nuevaVotacion && !estado.votacion && (
        <NuevaVotacion
          sugerencias={j.sugerencias}
          ocupado={ocupado}
          cancelar={() => setNuevaVotacion(false)}
          abrir={async (pregunta, opciones) => {
            if (await ejecutar(() => abrirVotacion(pregunta, opciones))) setNuevaVotacion(false);
          }}
        />
      )}

      {/* Tiradas pedidas por el DM */}
      {misTiradas.map((t) => (
        <TiradaPedida key={t.id} t={t} estado={estado} ocupado={ocupado} tirar={(insp) => ejecutar(() => tirarPendiente(t.id, insp))} />
      ))}
      {otrasTiradas.length > 0 && (
        <div className="space-y-0.5 text-sm text-stone-300">
          {otrasTiradas.map((t) => (
            <p key={t.id} className="flex flex-wrap items-center gap-x-2">
              <span className="min-w-0 flex-1">
                ⏳ Esperando a {t.nombre}: {t.etiqueta.replace('Tira ', '')}
                {t.cd ? `, CD ${t.cd}` : ''}
                {t.riesgo && <span className="text-amber-200"> · ⚠️ si falla: {t.riesgo}</span>}
                {t.ayuda && <span className="text-green-300"> · 🤝 le ayuda {t.ayuda}</span>}
              </span>
              {puedoAyudar && !t.ayuda && t.tipo !== 'muerte' && !t.concentracion && (
                <button
                  type="button"
                  disabled={ocupado}
                  onClick={() => ejecutar(() => ayudar(t.id))}
                  title="Le das ventaja en esta tirada. Gastas tu acción de este turno."
                  className="flex-none rounded-full border border-green-700 bg-green-950/40 px-2.5 py-0.5 text-xs text-green-100 hover:bg-green-900/50"
                >
                  🤝 Ayudar (usa tu acción)
                </button>
              )}
            </p>
          ))}
        </div>
      )}

      {/* Relojes de amenaza: todos ven cuánto falta */}
      {j.relojes.map((r) => (
        <div key={r.nombre} className="flex items-center gap-2 text-sm" aria-label={`${r.nombre}: ${r.actual} de ${r.total}`}>
          <span className={`min-w-0 flex-1 truncate ${r.actual >= r.total ? 'font-semibold text-red-300' : 'text-orange-200'}`}>
            {r.actual >= r.total ? '⏰' : '⏳'} {r.nombre}
          </span>
          <span className="flex flex-none gap-0.5" aria-hidden>
            {Array.from({ length: r.total }, (_, i) => (
              <span key={i} className={`h-2.5 w-3 rounded-sm ${i < r.actual ? 'bg-orange-500' : 'bg-stone-700'}`} />
            ))}
          </span>
          <span className="flex-none text-xs text-stone-400 tabular-nums" aria-hidden>
            {r.actual}/{r.total}
          </span>
        </div>
      ))}

      {/* Botín común: cada quien toma lo suyo */}
      {j.botin.length > 0 && (
        <section className="space-y-1 rounded-xl border border-yellow-700/70 bg-yellow-950/30 p-2 text-sm" aria-label="Botín">
          {/* En el celular va plegado para no tapar el chat; en la computadora siempre abierto. */}
          <button
            type="button"
            onClick={() => setVerBotin((x) => !x)}
            aria-expanded={verBotin}
            className="flex w-full items-center gap-2 text-left text-yellow-100 sm:pointer-events-none"
          >
            <span className="min-w-0 flex-1">
              💰 <strong>Botín</strong> <span className="sm:hidden">({j.botin.reduce((n, o) => n + o.cantidad, 0)})</span>
              <span className={verBotin ? '' : 'hidden sm:inline'}> · toma lo que quieras (si dos lo quieren, ¡voten!)</span>
            </span>
            <span className="flex-none text-xs text-yellow-300 sm:hidden">{verBotin ? '▲ Ocultar' : '▼ Ver y tomar'}</span>
          </button>
          <ul className={`space-y-1 ${verBotin ? '' : 'hidden sm:block'}`}>
            {j.botin.map((o, i) => (
              <li key={`${o.nombre}-${i}`} className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate" title={o.descripcion}>
                  {o.cantidad > 1 ? `${o.cantidad} × ` : ''}
                  {o.nombre}
                </span>
                {tengoPersonaje && (
                  <>
                    <button type="button" disabled={ocupado} onClick={() => ejecutar(() => tomarBotin(i))} className="rounded bg-stone-800 px-2 py-0.5 text-xs hover:bg-stone-700">
                      {o.cantidad > 1 ? 'Tomar 1' : 'Tomar'}
                    </button>
                    {o.cantidad > 1 && (
                      <button type="button" disabled={ocupado} onClick={() => ejecutar(() => tomarBotin(i, true))} className="rounded bg-stone-800 px-2 py-0.5 text-xs hover:bg-stone-700">
                        Todo
                      </button>
                    )}
                  </>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Sugerencias del DM: una sola fila que se desliza */}
      {j.iniciada && (j.sugerencias.length > 0 || tengoPersonaje) && (
        <div className="-mx-3 flex gap-1.5 overflow-x-auto px-3 pb-0.5" aria-label="Acciones sugeridas">
          {tengoPersonaje && !estado.votacion && (
            <button
              type="button"
              onClick={() => setNuevaVotacion((x) => !x)}
              className="flex-none rounded-full border border-sky-700 bg-sky-950/40 px-3 py-1 text-sm whitespace-nowrap text-sky-100 hover:bg-sky-900/50"
            >
              🗳️ Votar
            </button>
          )}
          {j.sugerencias.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => preparar(s)}
              className="max-w-[80%] flex-none truncate rounded-full border border-amber-700/70 bg-amber-950/30 px-3 py-1 text-sm text-amber-100 hover:bg-amber-900/40"
              title={s}
            >
              💡 {s}
            </button>
          ))}
        </div>
      )}

      {/* Más acciones (se abren con ➕) */}
      {mas && (
        <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6" aria-label="Acciones rápidas">
          {RAPIDOS.map(([icono, nombre, prefijo]) => (
            <button key={nombre} type="button" onClick={() => preparar(prefijo)} className="rounded-xl bg-stone-800 px-2 py-2 text-sm hover:bg-stone-700">
              <span className="block text-lg" aria-hidden>
                {icono}
              </span>
              {nombre}
            </button>
          ))}
          {tengoPersonaje && j.iniciada && (
            <>
              <BotonEspecial
                icono="🌀"
                nombre="Giro del destino"
                usado={j.sesion.giros.includes(estado.yo)}
                titulo="Una vez por sesión: agrega un detalle al mundo y el DM lo hace verdad"
                abrir={() => {
                  setEspecial('giro');
                  setMas(false);
                }}
              />
              <BotonEspecial
                icono="🎒"
                nombre="Ya lo tenía preparado"
                usado={j.sesion.preparados.includes(estado.yo)}
                titulo="Una vez por sesión: pagas ahora algo que compraste antes de salir"
                abrir={() => {
                  setEspecial('preparado');
                  setMas(false);
                }}
              />
              <BotonEspecial
                icono="🚫"
                nombre="Saltar esto"
                titulo="Anónimo: si algo te incomoda, el DM cambia la escena sin saber quién fue"
                abrir={() => {
                  setEspecial('saltar');
                  setMas(false);
                }}
              />
            </>
          )}
          {tengoPersonaje && (
            <button
              type="button"
              onClick={() => {
                setOoc((x) => !x);
                setMas(false);
              }}
              aria-pressed={ooc}
              className={`col-span-3 rounded-xl px-2 py-2 text-sm sm:col-span-6 ${ooc ? 'bg-sky-800 text-sky-50' : 'bg-stone-800 hover:bg-stone-700'}`}
            >
              🗨️ {ooc ? 'Volver a hablar como mi personaje' : 'Escribir fuera del juego (el DM no lo lee)'}
            </button>
          )}
        </div>
      )}

      {especial && (
        <PanelEspecial
          tipo={especial}
          oro={miPJ?.oro ?? 0}
          ocupado={ocupado}
          cerrar={() => setEspecial(null)}
          enviar={async (valor) => {
            const f = especial === 'giro' ? () => giro(valor) : especial === 'preparado' ? () => preparado(valor) : () => saltar(valor || undefined);
            if (await ejecutar(f)) setEspecial(null);
          }}
        />
      )}

      {fueraDelJuego && tengoPersonaje && (
        <p className="flex items-center gap-2 text-xs text-sky-200">
          🗨️ Fuera del juego: el DM no lo lee.
          <button className="underline" onClick={() => setOoc(false)}>
            Hablar como mi personaje
          </button>
        </p>
      )}

      {/* Línea principal: más · texto · dado · enviar */}
      <form onSubmit={enviar} className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setMas((x) => !x)}
          aria-expanded={mas}
          aria-label="Más acciones"
          className={`h-10 w-10 flex-none rounded-xl text-lg ${mas ? 'bg-amber-400 text-stone-950' : 'bg-stone-800 hover:bg-stone-700'}`}
        >
          {mas ? '✕' : '➕'}
        </button>
        <label htmlFor="que-haces" className="sr-only">
          ¿Qué haces?
        </label>
        <input
          id="que-haces"
          ref={entrada}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          maxLength={1000}
          enterKeyHint="send"
          placeholder={fueraDelJuego ? '🗨️ Mensaje para la mesa…' : '¿Qué haces?'}
          className="h-10 min-w-0 flex-1 rounded-xl border border-stone-600 bg-stone-950/60 focus:border-amber-400 px-3"
        />
        <label htmlFor="dado-rapido" className="sr-only">
          Dado
        </label>
        <select
          id="dado-rapido"
          value={caras}
          onChange={(e) => {
            const c = Number(e.target.value);
            setCaras(c);
            local.guardar('dado-elegido', c);
          }}
          className="h-10 flex-none rounded-xl border border-stone-600 bg-stone-950/60 focus:border-amber-400 px-1 text-sm"
        >
          {CARAS.map((c) => (
            <option key={c} value={c}>
              d{c}
            </option>
          ))}
        </select>
        <button
          type="button"
          aria-label={`Tirar un d${caras}`}
          title={`Tirar un d${caras}`}
          disabled={ocupado}
          onClick={() => ejecutar(() => tirar({ caras: caras as PeticionTirada['caras'], cantidad: 1, modificador: 0, modo: 'normal' }))}
          className="h-10 w-10 flex-none rounded-xl border border-stone-600 bg-stone-800 text-lg hover:border-amber-400 hover:bg-stone-700 disabled:opacity-50"
        >
          🎲
        </button>
        <Boton type="submit" disabled={!texto.trim() || ocupado} className="h-10 flex-none px-3" aria-label="Enviar">
          ➤
        </Boton>
      </form>

      {error && (
        <p role="alert" className="text-sm text-red-300">
          ⚠️ {error}
        </p>
      )}
    </div>
  );
}

/** Modo con el que se tirará, igual que lo calcula el servidor (condiciones propias y del objetivo). */
export function modoPrevisto(estado: EstadoSala, t: TiradaPendiente, inspiracion: boolean) {
  const pj = estado.personajes.find((p) => p.id === t.personajeId)?.personaje;
  const objetivo = t.objetivo ? (estado.juego.monstruos.find((m) => m.id === t.objetivo)?.condiciones ?? []) : [];
  const inf = influencias(t.tipo as TipoTirada, pj?.estado?.condiciones ?? [], objetivo, t.caracteristica);
  if (inspiracion) inf.ventaja.push('✨ inspiración');
  if (t.ayuda) inf.ventaja.push(`🤝 ayuda de ${t.ayuda}`);
  return { ...combinarModo(t.modo as Modo, inf), fallaSola: inf.fallaSola };
}

function BotonEspecial({ icono, nombre, titulo, usado, abrir }: { icono: string; nombre: string; titulo: string; usado?: boolean; abrir: () => void }) {
  return (
    <button type="button" onClick={abrir} disabled={usado} title={usado ? 'Ya lo usaste en esta sesión' : titulo} className="rounded-xl bg-stone-800 px-2 py-2 text-sm hover:bg-stone-700 disabled:opacity-40">
      <span className="block text-lg" aria-hidden>
        {icono}
      </span>
      {nombre}
      {usado && <span className="block text-xs text-stone-400">ya usado</span>}
    </button>
  );
}

const TEXTOS_ESPECIAL = {
  giro: {
    titulo: '🌀 Giro del destino',
    ayuda: 'Una vez por sesión agregas un detalle al mundo y el DM lo hace verdad. Cambia la historia, no las reglas: no te da objetos, oro ni éxitos.',
    ejemplo: '¡El tabernero es mi primo!',
    boton: '🌀 Que así sea',
  },
  saltar: {
    titulo: '🚫 Saltar esto',
    ayuda: 'Es anónimo: nadie sabe quién lo pidió. El DM deja atrás la escena con naturalidad. Si quieres, di el tema para que no vuelva a salir.',
    ejemplo: 'Tema a evitar (opcional)',
    boton: '🚫 Saltar',
  },
} as const;

/** El panel de una mecánica especial: giro del destino, «ya lo tenía preparado» o saltar esto. */
function PanelEspecial({
  tipo,
  oro,
  ocupado,
  cerrar,
  enviar,
}: {
  tipo: Exclude<Especial, null>;
  oro: number;
  ocupado: boolean;
  cerrar: () => void;
  enviar: (valor: string) => void;
}) {
  const [valor, setValor] = useState('');
  if (tipo === 'preparado') {
    const elegido = PREPARABLES.find((o) => o.id === valor);
    return (
      <section className="space-y-2 rounded-xl border border-amber-700 bg-amber-950/30 p-2 text-sm" aria-label="Ya lo tenía preparado">
        <p className="text-amber-100">
          🎒 <strong>Ya lo tenía preparado</strong>: una vez por sesión, pagas ahora algo que compraste antes de salir (hasta 50 po). Tienes {oro} po.
        </p>
        <select value={valor} onChange={(e) => setValor(e.target.value)} aria-label="Qué compraste" className="h-9 w-full rounded-xl border border-stone-600 bg-stone-950/60 focus:border-amber-400 px-2">
          <option value="">Elige qué compraste…</option>
          {PREPARABLES.map((o) => (
            <option key={o.id} value={o.id} disabled={o.precio.po > oro}>
              {o.nombre}
              {o.precio.cantidad > 1 ? ` (×${o.precio.cantidad})` : ''} · {o.precio.po} po
            </option>
          ))}
        </select>
        <div className="flex items-center gap-2">
          <Boton className="py-1" disabled={ocupado || !elegido} onClick={() => enviar(valor)}>
            🎒 {elegido ? `Pagar ${elegido.precio.po} po` : 'Pagar'}
          </Boton>
          <button className="text-stone-400 underline hover:text-stone-200" onClick={cerrar}>
            Cancelar
          </button>
        </div>
      </section>
    );
  }
  const t = TEXTOS_ESPECIAL[tipo];
  return (
    <section className={`space-y-2 rounded-xl border p-2 text-sm ${tipo === 'saltar' ? 'border-red-800 bg-red-950/30' : 'border-violet-700 bg-violet-950/30'}`} aria-label={t.titulo}>
      <p>
        <strong>{t.titulo}</strong>: {t.ayuda}
      </p>
      <input
        value={valor}
        onChange={(e) => setValor(e.target.value)}
        maxLength={tipo === 'giro' ? 200 : 60}
        placeholder={t.ejemplo}
        aria-label={t.titulo}
        className="h-9 w-full rounded-xl border border-stone-600 bg-stone-950/60 focus:border-amber-400 px-3"
      />
      <div className="flex items-center gap-2">
        <Boton className="py-1" disabled={ocupado || (tipo === 'giro' && valor.trim().length < 3)} onClick={() => enviar(valor.trim())}>
          {t.boton}
        </Boton>
        <button className="text-stone-400 underline hover:text-stone-200" onClick={cerrar}>
          Cancelar
        </button>
      </div>
    </section>
  );
}

/** La tirada que pidió el DM: qué se arriesga, con qué ventaja o desventaja, y la opción de gastar inspiración. */
function TiradaPedida({ t, estado, ocupado, tirar }: { t: TiradaPendiente; estado: EstadoSala; ocupado: boolean; tirar: (inspiracion: boolean) => void }) {
  const [usar, setUsar] = useState(false);
  const inspirado = !!estado.personajes.find((p) => p.id === t.personajeId)?.personaje.estado?.inspirado;
  const { modo, razon, fallaSola } = modoPrevisto(estado, t, usar && inspirado);
  return (
    <div className="space-y-1.5 rounded-xl border border-amber-500/70 bg-amber-950/30 p-2">
      <Boton className="w-full py-3 text-xl" disabled={ocupado} onClick={() => tirar(usar && inspirado)}>
        🎲 {t.etiqueta} ({conSigno(t.bono)}){modo !== 'normal' ? ` con ${modo}` : ''}
      </Boton>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        {t.cd !== undefined && <span className="text-stone-300">🎯 CD {t.cd}</span>}
        {t.riesgo && <span className="text-amber-100">⚠️ Si fallas: {t.riesgo}</span>}
        {razon && <span className="text-sky-200">ℹ️ {razon}</span>}
        {fallaSola && <span className="text-red-300">✖️ Fallas sola: estás {fallaSola}</span>}
      </div>
      {inspirado && (
        <label className="flex items-center gap-2 text-sm text-amber-200">
          <input type="checkbox" className="accent-amber-400" checked={usar} onChange={(e) => setUsar(e.target.checked)} />
          ✨ Gastar mi inspiración para tirar con ventaja
        </label>
      )}
    </div>
  );
}

function TarjetaVotacion({
  v,
  estado,
  puedeCerrar,
  ocupado,
  votar,
  cerrar,
}: {
  v: Votacion;
  estado: EstadoSala;
  puedeCerrar: boolean;
  ocupado: boolean;
  votar: (i: number) => void;
  cerrar: (cancelar: boolean) => void;
}) {
  const nombre = (id: string) => estado.jugadores.find((x) => x.id === id)?.nombre ?? '?';
  const mio = v.votos[estado.yo];
  const total = Object.keys(v.votos).length;
  const votantes = estado.personajes.filter((p) => {
    const j = estado.jugadores.find((x) => x.id === p.jugadorId);
    return j && !j.ausente && j.conectado;
  });
  const faltan = votantes.filter((p) => !(p.jugadorId in v.votos)).map((p) => nombre(p.jugadorId));
  const puedoVotar = estado.personajes.some((p) => p.jugadorId === estado.yo);
  return (
    <section className="space-y-1.5 rounded-xl border border-sky-700 bg-sky-950/40 p-2" aria-label="Votación">
      <p className="text-sm text-sky-100">
        🗳️ <strong>{v.pregunta}</strong> <span className="text-sky-300/80">· abrió {v.autor}</span>
      </p>
      <div className="grid gap-1.5">
        {v.opciones.map((o, i) => {
          const quienes = Object.entries(v.votos)
            .filter(([, x]) => x === i)
            .map(([id]) => nombre(id));
          return (
            <button
              key={i}
              type="button"
              disabled={!puedoVotar || ocupado}
              onClick={() => votar(i)}
              aria-pressed={mio === i}
              className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-left text-sm ${mio === i ? 'border-amber-400 bg-amber-950/40 text-amber-50' : 'border-stone-700 bg-stone-900 hover:border-sky-500'}`}
            >
              <span className="min-w-0 flex-1">
                {mio === i ? '✅ ' : ''}
                {o}
                {quienes.length > 0 && <span className="block text-xs text-stone-400">{quienes.join(', ')}</span>}
              </span>
              <span className="flex-none font-semibold tabular-nums">{quienes.length}</span>
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center gap-2 text-xs text-sky-200">
        <span className="min-w-0 flex-1">{faltan.length ? `Faltan por votar: ${faltan.join(', ')}` : `${total} ${total === 1 ? 'voto' : 'votos'}`}</span>
        {puedeCerrar && (
          <>
            <Boton variante="secundario" className="py-1 text-xs" disabled={ocupado || !total} onClick={() => cerrar(false)}>
              ✅ Cerrar y decidir
            </Boton>
            <button className="text-stone-400 underline hover:text-stone-200" disabled={ocupado} onClick={() => cerrar(true)}>
              Cancelar
            </button>
          </>
        )}
      </div>
    </section>
  );
}

function NuevaVotacion({
  sugerencias,
  ocupado,
  abrir,
  cancelar,
}: {
  sugerencias: string[];
  ocupado: boolean;
  abrir: (pregunta: string, opciones: string[]) => void;
  cancelar: () => void;
}) {
  const [pregunta, setPregunta] = useState('');
  const [marcadas, setMarcadas] = useState<string[]>(sugerencias.slice(0, 5));
  const [otras, setOtras] = useState(['', '']);
  const opciones = [...marcadas, ...otras.map((x) => x.trim()).filter(Boolean)].slice(0, 5);
  return (
    <section className="space-y-2 rounded-xl border border-sky-700 bg-sky-950/40 p-2 text-sm" aria-label="Nueva votación">
      <p className="text-sky-100">🗳️ <strong>Nueva votación</strong>: lo que gane se manda al DM como la acción de todo el grupo.</p>
      <input
        value={pregunta}
        onChange={(e) => setPregunta(e.target.value)}
        maxLength={120}
        placeholder="¿Qué hacemos? (opcional)"
        aria-label="Pregunta"
        className="h-9 w-full rounded-xl border border-stone-600 bg-stone-950/60 focus:border-amber-400 px-3"
      />
      {sugerencias.map((s) => (
        <label key={s} className="flex items-start gap-2">
          <input
            type="checkbox"
            className="mt-1 accent-amber-400"
            checked={marcadas.includes(s)}
            onChange={(e) => setMarcadas((xs) => (e.target.checked ? [...xs, s] : xs.filter((x) => x !== s)))}
          />
          <span>💡 {s}</span>
        </label>
      ))}
      {otras.map((o, i) => (
        <input
          key={i}
          value={o}
          onChange={(e) => setOtras((xs) => xs.map((x, k) => (k === i ? e.target.value : x)))}
          maxLength={200}
          placeholder="✏️ Otra opción…"
          aria-label={`Otra opción ${i + 1}`}
          className="h-9 w-full rounded-xl border border-stone-600 bg-stone-950/60 focus:border-amber-400 px-3"
        />
      ))}
      <div className="flex items-center gap-2">
        <Boton className="py-1" disabled={ocupado || opciones.length < 2} onClick={() => abrir(pregunta, opciones)}>
          🗳️ Abrir votación
        </Boton>
        <button className="text-stone-400 underline hover:text-stone-200" onClick={cancelar}>
          Cancelar
        </button>
        {opciones.length < 2 && <span className="text-xs text-amber-200">Elige o escribe al menos 2 opciones</span>}
      </div>
    </section>
  );
}

function Aviso({ tono, children }: { tono: 'ambar' | 'rojo'; children: React.ReactNode }) {
  return (
    <div className={`rounded-xl border px-3 py-1.5 text-sm ${tono === 'rojo' ? 'border-red-800 bg-red-950/50 text-red-100' : 'border-amber-800 bg-amber-950/40 text-amber-100'}`} role="status">
      {children}
    </div>
  );
}
