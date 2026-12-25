import { useEffect, useRef, useState } from 'react';
import { CONDICIONES } from '../../shared/juego';
import { calcular, type ObjetoInventario } from '../../shared/personaje';
import type { EstadoSala } from '../../shared/types';
import { Boton } from '../ui';
import type { Respuesta } from '../useSala';
import { SesionCeroPanel } from './Espectaculo';

/** Menú del anfitrión: pausa, deshacer, rehacer, fin de sesión, acuerdos de la mesa, ausentes, corregir hojas y gasto. */
export function Anfitrion({
  estado,
  anfitrion,
  ajustarSesion,
  cerrar,
}: {
  estado: EstadoSala;
  anfitrion: (d: Record<string, unknown>) => Promise<Respuesta>;
  ajustarSesion?: (d: Record<string, unknown>) => Promise<Respuesta>;
  cerrar: () => void;
}) {
  const [confirmarFin, setConfirmarFin] = useState(false);
  const dialogo = useRef<HTMLDialogElement>(null);
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [pjId, setPjId] = useState(estado.personajes[0]?.id ?? '');
  const fila = estado.personajes.find((p) => p.id === pjId);
  const [pv, setPv] = useState(0);
  const [oro, setOro] = useState(0);
  const [condiciones, setCondiciones] = useState<string[]>([]);
  const [equipo, setEquipo] = useState<ObjetoInventario[]>([]);

  useEffect(() => {
    dialogo.current?.showModal();
  }, []);
  useEffect(() => {
    if (!fila) return;
    setPv(fila.personaje.estado?.pv ?? calcular(fila.personaje).pvMax);
    setOro(fila.personaje.oro);
    setCondiciones(fila.personaje.estado?.condiciones ?? []);
    setEquipo(fila.personaje.equipo.map((o) => ({ ...o })));
  }, [pjId]);

  async function hacer(d: Record<string, unknown>, ok: string) {
    const r = await anfitrion(d);
    setMensaje(r.ok ? ok : r.error);
  }

  const ocupado = estado.juego.dm === 'pensando';

  return (
    <dialog ref={dialogo} onClose={cerrar} className="m-auto w-[min(42rem,calc(100vw-2rem))] rounded-2xl border border-stone-700 bg-stone-950 p-0 text-stone-100 backdrop:bg-black/70">
      <div className="max-h-[85vh] space-y-5 overflow-y-auto p-5">
        <header className="flex items-center justify-between">
          <h2 className="font-serif text-2xl text-amber-300">Menú del anfitrión</h2>
          <Boton variante="fantasma" onClick={() => dialogo.current?.close()} aria-label="Cerrar">
            ✕
          </Boton>
        </header>
        {mensaje && (
          <p role="status" className="rounded-xl bg-stone-800 px-3 py-2 text-sm">
            {mensaje}
          </p>
        )}

        <section className="space-y-2">
          <h3 className="font-serif text-lg text-amber-200">Partida</h3>
          <div className="flex flex-wrap gap-2">
            <Boton variante="secundario" onClick={() => hacer({ accion: 'pausar', valor: !estado.pausada }, estado.pausada ? 'Partida reanudada' : 'Partida en pausa')}>
              {estado.pausada ? '▶️ Reanudar' : '⏸️ Pausar'}
            </Boton>
            <Boton variante="secundario" disabled={ocupado} onClick={() => hacer({ accion: 'deshacer' }, 'Se deshizo el último turno del DM; las acciones quedan pendientes.')}>
              ↩️ Deshacer último turno
            </Boton>
            <Boton variante="secundario" disabled={ocupado} onClick={() => hacer({ accion: 'rehacer' }, 'El DM rehace su narración.')}>
              🔁 Pedir al DM que rehaga la narración
            </Boton>
          </div>
          {estado.juego.iniciada && (
            <div className="rounded-xl border border-stone-700 p-2">
              {confirmarFin ? (
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="min-w-0 flex-1">¿Terminar la sesión {estado.juego.sesion.numero}? Sale la tarjeta para compartir y se renuevan el giro del destino y «ya lo tenía preparado».</span>
                  <Boton
                    disabled={ocupado}
                    onClick={async () => {
                      setConfirmarFin(false);
                      await hacer({ accion: 'terminar_sesion' }, '🏁 Sesión terminada: el resumen aparece en el chat en unos segundos.');
                    }}
                  >
                    🏁 Sí, terminar
                  </Boton>
                  <button className="text-stone-400 underline" onClick={() => setConfirmarFin(false)}>
                    Seguir jugando
                  </button>
                </div>
              ) : (
                <Boton variante="secundario" disabled={ocupado} onClick={() => setConfirmarFin(true)}>
                  🏁 Terminar la sesión {estado.juego.sesion.numero}
                </Boton>
              )}
            </div>
          )}
          <p className="text-sm text-stone-400">
            Gasto de IA: esta campaña US${estado.gasto.campana.toFixed(3)} · este mes US${estado.gasto.mes.toFixed(3)} de US${estado.gasto.tope}
          </p>
        </section>

        {ajustarSesion && (
          <section className="space-y-1">
            <h3 className="font-serif text-lg text-amber-200">Acuerdos de la mesa</h3>
            <p className="text-sm text-stone-400">Se pueden cambiar a mitad de la partida: el DM los toma en cuenta desde su siguiente turno.</p>
            <SesionCeroPanel estado={estado} ajustar={ajustarSesion} titulo={null} />
          </section>
        )}

        <section className="space-y-2">
          <h3 className="font-serif text-lg text-amber-200">Jugadores ausentes</h3>
          <p className="text-sm text-stone-400">Un personaje ausente queda en segundo plano y el DM no lo espera.</p>
          <ul className="space-y-1">
            {estado.jugadores.map((j) => (
              <li key={j.id}>
                <label className="flex items-center gap-2">
                  <input type="checkbox" className="accent-amber-400" checked={j.ausente} onChange={(e) => hacer({ accion: 'ausente', jugadorId: j.id, valor: e.target.checked }, 'Listo')} />
                  {j.nombre} {j.conectado ? '' : <span className="text-xs text-stone-400">(desconectado)</span>}
                </label>
              </li>
            ))}
          </ul>
        </section>

        {fila && (
          <section className="space-y-3">
            <h3 className="font-serif text-lg text-amber-200">Corregir una hoja</h3>
            <select value={pjId} onChange={(e) => setPjId(e.target.value)} className="w-full rounded-xl border border-stone-600 bg-stone-950/60 focus:border-amber-400 px-3 py-2" aria-label="Personaje">
              {estado.personajes.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.personaje.nombre}
                </option>
              ))}
            </select>
            <div className="flex flex-wrap gap-4">
              <label className="text-sm">
                PV (máx. {calcular(fila.personaje).pvMax})
                <input type="number" min={0} max={calcular(fila.personaje).pvMax} value={pv} onChange={(e) => setPv(Number(e.target.value))} className="ml-2 w-20 rounded border border-stone-600 bg-stone-900 px-2 py-1" />
              </label>
              <label className="text-sm">
                Oro
                <input type="number" min={0} value={oro} onChange={(e) => setOro(Number(e.target.value))} className="ml-2 w-24 rounded border border-stone-600 bg-stone-900 px-2 py-1" />
              </label>
            </div>
            <fieldset>
              <legend className="mb-1 text-sm text-stone-300">Condiciones</legend>
              <div className="flex flex-wrap gap-x-3 gap-y-1 text-sm">
                {CONDICIONES.map((c) => (
                  <label key={c} className="flex items-center gap-1">
                    <input type="checkbox" className="accent-amber-400" checked={condiciones.includes(c)} onChange={(e) => setCondiciones(e.target.checked ? [...condiciones, c] : condiciones.filter((x) => x !== c))} />
                    {c}
                  </label>
                ))}
              </div>
            </fieldset>
            <fieldset>
              <legend className="mb-1 text-sm text-stone-300">Inventario</legend>
              <ul className="space-y-1">
                {equipo.map((o, i) => (
                  <li key={`${o.id}-${i}`} className="flex items-center gap-2 text-sm">
                    <input
                      type="number"
                      min={0}
                      aria-label={`Cantidad de ${o.nombre}`}
                      value={o.cantidad}
                      onChange={(e) => setEquipo(equipo.map((x, j) => (j === i ? { ...x, cantidad: Number(e.target.value) } : x)))}
                      className="w-16 rounded border border-stone-600 bg-stone-900 px-2 py-0.5"
                    />
                    <span className="flex-1">{o.nombre}</span>
                  </li>
                ))}
              </ul>
            </fieldset>
            <Boton
              disabled={ocupado}
              onClick={() => hacer({ accion: 'corregir', personajeId: pjId, pv, oro, condiciones, equipo: equipo.filter((o) => o.cantidad > 0) }, `Hoja de ${fila.personaje.nombre} corregida`)}
            >
              Guardar corrección
            </Boton>
          </section>
        )}
      </div>
    </dialog>
  );
}
