import { useState } from 'react';
import { Check, Vote } from 'lucide-react';
import type { EstadoSala, Votacion } from '../../../shared/types';
import { Boton } from '../../ui';
import { Retrato } from '../Medalla';

/** Votación abierta: cada opción es una barra que se llena, con la cara de quien votó. */
export function TarjetaVotacion({ v, estado, puedeCerrar, ocupado, votar, cerrar }: { v: Votacion; estado: EstadoSala; puedeCerrar: boolean; ocupado: boolean; votar: (i: number) => void; cerrar: (cancelar: boolean) => void }) {
  const jugador = (id: string) => estado.jugadores.find((x) => x.id === id);
  const pj = (id: string) => estado.personajes.find((p) => p.jugadorId === id)?.personaje;
  const mio = v.votos[estado.yo];
  const total = Object.keys(v.votos).length;
  const votantes = estado.personajes.filter((p) => {
    const j = jugador(p.jugadorId);
    return j && !j.ausente && j.conectado;
  });
  const faltan = votantes.filter((p) => !(p.jugadorId in v.votos)).map((p) => jugador(p.jugadorId)?.nombre ?? '?');
  const puedoVotar = estado.personajes.some((p) => p.jugadorId === estado.yo);
  return (
    <section className="aviso fam-cielo anim-subir space-y-2.5 p-3" aria-label="Votación">
      <p className="flex items-center gap-2.5">
        <span className="insignia" aria-hidden>
          <Vote />
        </span>
        <span className="min-w-0 flex-1 leading-tight">
          <strong className="titulo block text-xl">{v.pregunta}</strong>
          <span className="text-xs font-bold opacity-80">La abrió {v.autor}</span>
        </span>
      </p>
      <div className="grid gap-2">
        {v.opciones.map((o, i) => {
          const quienes = Object.entries(v.votos).filter(([, x]) => x === i);
          const pct = votantes.length ? (quienes.length / votantes.length) * 100 : 0;
          return (
            <button key={i} type="button" disabled={!puedoVotar || ocupado} onClick={() => votar(i)} aria-pressed={mio === i} className="carta-tocable relative flex min-h-12 items-center gap-2 overflow-hidden px-3 py-2 text-tinta">
              <span className="absolute inset-0 origin-left bg-[#cfe3f8] transition-transform duration-500" style={{ transform: `scaleX(${pct / 100})` }} aria-hidden />
              <span className={`relative flex size-6 flex-none items-center justify-center rounded-full border-2 ${mio === i ? 'border-cielo bg-cielo text-white' : 'border-linea-2 bg-white'}`} aria-hidden>
                {mio === i && <Check className="size-3.5! stroke-[4]" />}
              </span>
              <span className="relative min-w-0 flex-1 leading-tight font-bold">{o}</span>
              <span className="relative flex flex-none" title={quienes.map(([id]) => jugador(id)?.nombre).join(', ')}>
                {quienes.map(([id]) => (
                  <span key={id} className="anim-brotar -ml-3 first:ml-0">
                    <Retrato nombre={pj(id)?.nombre ?? '?'} clase={pj(id)?.clase} imagen={pj(id)?.identidad.imagen} color={jugador(id)?.color} tam="sm" />
                  </span>
                ))}
              </span>
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center gap-2 text-sm font-bold">
        <span className="min-w-0 flex-1">{faltan.length ? `Faltan por votar: ${faltan.join(', ')}` : `${total} ${total === 1 ? 'voto' : 'votos'}`}</span>
        {puedeCerrar && (
          <>
            <Boton variante="fantasma" tam="chico" disabled={ocupado} onClick={() => cerrar(true)}>
              Cancelar
            </Boton>
            <Boton variante="familia" tam="chico" disabled={ocupado || !total} onClick={() => cerrar(false)}>
              <Check /> Cerrar y decidir
            </Boton>
          </>
        )}
      </div>
    </section>
  );
}

export function NuevaVotacion({ sugerencias, ocupado, abrir }: { sugerencias: string[]; ocupado: boolean; abrir: (pregunta: string, opciones: string[]) => void }) {
  const [pregunta, setPregunta] = useState('');
  const [marcadas, setMarcadas] = useState<string[]>(sugerencias.slice(0, 5));
  const [otras, setOtras] = useState(['', '']);
  const opciones = [...marcadas, ...otras.map((x) => x.trim()).filter(Boolean)].slice(0, 5);
  return (
    <div className="space-y-2.5">
      <p className="text-sm font-semibold text-tinta-2">Lo que gane se manda al DM como la acción de todo el grupo.</p>
      <input value={pregunta} onChange={(e) => setPregunta(e.target.value)} maxLength={120} placeholder="¿Qué hacemos? (opcional)" aria-label="Pregunta" className="campo" />
      {sugerencias.map((s) => (
        <label key={s} className="carta-tocable flex items-center gap-2.5 px-3 py-2 font-bold">
          <input type="checkbox" className="size-5 flex-none" checked={marcadas.includes(s)} onChange={(e) => setMarcadas((xs) => (e.target.checked ? [...xs, s] : xs.filter((x) => x !== s)))} />
          <span className="leading-tight">{s}</span>
        </label>
      ))}
      {otras.map((o, i) => (
        <input key={i} value={o} onChange={(e) => setOtras((xs) => xs.map((x, k) => (k === i ? e.target.value : x)))} maxLength={200} placeholder="Otra opción…" aria-label={`Otra opción ${i + 1}`} className="campo" />
      ))}
      <Boton variante="familia" className="w-full" disabled={ocupado || opciones.length < 2} onClick={() => abrir(pregunta, opciones)}>
        <Vote /> {opciones.length < 2 ? 'Elige al menos 2 opciones' : 'Abrir votación'}
      </Boton>
    </div>
  );
}
