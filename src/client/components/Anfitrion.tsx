import { useEffect, useState } from 'react';
import { Coins, Compass, Crown, Download, Flag, Pause, Play, RefreshCw, Undo2, UserCog, UsersRound } from 'lucide-react';
import { CONDICIONES } from '../../shared/juego';
import { calcular, type ObjetoInventario } from '../../shared/personaje';
import type { EstadoSala } from '../../shared/types';
import { ICONO_CONDICION } from '../iconos';
import { Aviso, Boton, Interruptor, Ventana } from '../ui';
import type { Respuesta } from '../useSala';
import { SesionCeroPanel } from './Espectaculo';
import { Plegable } from './Hoja';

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
  const [mensaje, setMensaje] = useState<{ texto: string; error?: boolean } | null>(null);
  const [pjId, setPjId] = useState(estado.personajes[0]?.id ?? '');
  const fila = estado.personajes.find((p) => p.id === pjId);
  const [pv, setPv] = useState(0);
  const [oro, setOro] = useState(0);
  const [condiciones, setCondiciones] = useState<string[]>([]);
  const [equipo, setEquipo] = useState<ObjetoInventario[]>([]);

  useEffect(() => {
    if (!fila) return;
    setPv(fila.personaje.estado?.pv ?? calcular(fila.personaje).pvMax);
    setOro(fila.personaje.oro);
    setCondiciones(fila.personaje.estado?.condiciones ?? []);
    setEquipo(fila.personaje.equipo.map((o) => ({ ...o })));
  }, [pjId]);

  async function hacer(d: Record<string, unknown>, ok: string) {
    const r = await anfitrion(d);
    setMensaje(r.ok ? { texto: ok } : { texto: r.error, error: true });
  }

  const ocupado = estado.juego.dm === 'pensando';
  const pvMax = fila ? calcular(fila.personaje).pvMax : 0;

  return (
    <Ventana titulo="Menú del anfitrión" Icono={Crown} familia="oro" ancho="44rem" cerrar={cerrar}>
      <div className="space-y-4">
        {mensaje && (
          <Aviso familia={mensaje.error ? 'rubi' : 'bosque'} className="anim-subir sticky top-0 z-10 font-bold">
            {mensaje.texto}
          </Aviso>
        )}

        <div className="grid gap-2 sm:grid-cols-3">
          <Boton variante={estado.pausada ? 'primario' : 'secundario'} onClick={() => hacer({ accion: 'pausar', valor: !estado.pausada }, estado.pausada ? 'Partida reanudada' : 'Partida en pausa')}>
            {estado.pausada ? <Play /> : <Pause />} {estado.pausada ? 'Reanudar' : 'Pausar'}
          </Boton>
          <Boton variante="secundario" disabled={ocupado} onClick={() => hacer({ accion: 'deshacer' }, 'Se deshizo el último turno del DM; las acciones quedan pendientes.')}>
            <Undo2 /> Deshacer último turno
          </Boton>
          <Boton variante="secundario" disabled={ocupado} onClick={() => hacer({ accion: 'rehacer' }, 'El DM rehace su narración.')}>
            <RefreshCw /> Que lo narre distinto
          </Boton>
        </div>

        {estado.juego.iniciada &&
          (confirmarFin ? (
            <div className="aviso fam-oro anim-subir space-y-2.5 p-3">
              <p className="font-semibold">¿Terminar la sesión {estado.juego.sesion.numero}? Sale la tarjeta para compartir y se renuevan el giro del destino y «ya lo tenía preparado».</p>
              <div className="flex flex-wrap gap-2">
                <Boton
                  disabled={ocupado}
                  onClick={async () => {
                    setConfirmarFin(false);
                    await hacer({ accion: 'terminar_sesion' }, 'Sesión terminada: el resumen aparece en la historia en unos segundos.');
                  }}
                >
                  <Flag /> Sí, terminar
                </Boton>
                <Boton variante="fantasma" onClick={() => setConfirmarFin(false)}>
                  Seguir jugando
                </Boton>
              </div>
            </div>
          ) : (
            <Boton variante="secundario" className="w-full" disabled={ocupado} onClick={() => setConfirmarFin(true)}>
              <Flag className="text-[#c98a12]" /> Terminar la sesión {estado.juego.sesion.numero}
            </Boton>
          ))}

        {ajustarSesion && (
          <Plegable titulo="Acuerdos de la mesa" Icono={Compass} familia="turquesa" nota={{ tranquila: 'Tranquila', heroica: 'Heroica', letal: 'Letal' }[estado.juego.sesionCero.dificultad]}>
            <p className="mb-3 text-sm text-tinta-3">Se pueden cambiar a mitad de la partida: el DM los toma en cuenta desde su siguiente turno.</p>
            <SesionCeroPanel estado={estado} ajustar={ajustarSesion} titulo={null} />
          </Plegable>
        )}

        <Plegable titulo="Quién está jugando" Icono={UsersRound} familia="cielo" nota={`${estado.jugadores.filter((j) => !j.ausente).length} de ${estado.jugadores.length}`}>
          <p className="mb-1 text-sm text-tinta-3">Apaga a quien no vino: su personaje queda en segundo plano y el DM no lo espera.</p>
          {estado.jugadores.map((j) => (
            <Interruptor key={j.id} activo={!j.ausente} cambiar={() => hacer({ accion: 'ausente', jugadorId: j.id, valor: !j.ausente }, j.ausente ? `${j.nombre} vuelve a la mesa` : `${j.nombre} queda ausente`)} ayuda={j.conectado ? undefined : 'Desconectado'}>
              {j.nombre}
            </Interruptor>
          ))}
        </Plegable>

        {fila && (
          <Plegable titulo="Corregir una hoja" Icono={UserCog} familia="violeta" nota="Vida, oro, objetos">
            <div className="space-y-4">
              <select value={pjId} onChange={(e) => setPjId(e.target.value)} className="campo" aria-label="Personaje">
                {estado.personajes.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.personaje.nombre}
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-3">
                <label className="block text-sm font-bold text-tinta-2">
                  Vida (máx. {pvMax})
                  <input type="number" inputMode="numeric" min={0} max={pvMax} value={pv} onChange={(e) => setPv(Number(e.target.value))} className="campo mt-1" />
                </label>
                <label className="block text-sm font-bold text-tinta-2">
                  Oro
                  <input type="number" inputMode="numeric" min={0} value={oro} onChange={(e) => setOro(Number(e.target.value))} className="campo mt-1" />
                </label>
              </div>
              <fieldset>
                <legend className="mb-1.5 text-sm font-bold text-tinta-2">Condiciones</legend>
                <div className="flex flex-wrap gap-1.5">
                  {CONDICIONES.map((c) => {
                    const si = condiciones.includes(c);
                    const Icono = ICONO_CONDICION[c];
                    return (
                      <button key={c} type="button" aria-pressed={si} onClick={() => setCondiciones(si ? condiciones.filter((x) => x !== c) : [...condiciones, c])} className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border-2 px-3 text-sm font-bold ${si ? 'border-brasa bg-brasa text-white' : 'border-linea-2 bg-white text-tinta-2'}`}>
                        {Icono && <Icono className="size-4!" />} {c}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
              <fieldset>
                <legend className="mb-1.5 text-sm font-bold text-tinta-2">Mochila (pon 0 para quitar)</legend>
                <ul className="space-y-1.5">
                  {equipo.map((o, i) => (
                    <li key={`${o.id}-${i}`} className="flex items-center gap-2.5">
                      <input type="number" inputMode="numeric" min={0} aria-label={`Cantidad de ${o.nombre}`} value={o.cantidad} onChange={(e) => setEquipo(equipo.map((x, j) => (j === i ? { ...x, cantidad: Number(e.target.value) } : x)))} className="campo min-h-10 w-20 py-1" />
                      <span className="flex-1 font-semibold">{o.nombre}</span>
                    </li>
                  ))}
                </ul>
              </fieldset>
              <Boton className="w-full" disabled={ocupado} onClick={() => hacer({ accion: 'corregir', personajeId: pjId, pv, oro, condiciones, equipo: equipo.filter((o) => o.cantidad > 0) }, `Hoja de ${fila.personaje.nombre} corregida`)}>
                Guardar corrección
              </Boton>
            </div>
          </Plegable>
        )}

        <div className="flex flex-wrap items-center gap-x-4 gap-y-3 px-1">
          <p className="flex min-w-56 flex-1 items-center gap-2 text-sm text-tinta-3">
            <Coins /> Gasto de IA: esta campaña US${estado.gasto.campana.toFixed(3)} · este mes US${estado.gasto.mes.toFixed(3)} de US${estado.gasto.tope}
          </p>
          <a href={`/api/campanas/${estado.campana.id}/exportar`} download className="boton boton-secundario boton-chico" title="Un .zip con la historia, los personajes y las imágenes">
            <Download /> Descargar la campaña
          </a>
        </div>
      </div>
    </Ventana>
  );
}

