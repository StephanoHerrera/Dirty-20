import type { CSSProperties } from 'react';
import { Brain, Crown, Heart, Skull, Sparkles, Swords, WifiOff } from 'lucide-react';
import { clasePorId, conjuroPorId } from '../../shared/contenido';
import type { EstadoSala } from '../../shared/types';
import { actoresDe, type Actor } from '../actores';
import { ICONO_CONDICION } from '../iconos';
import { BarraVida, Medalla, Retrato } from './Medalla';
import { Termino } from './Termino';

/** La armadura, en un escudo: el número que hay que igualar para pegarle. */
function EscudoCA({ valor, tam = 38 }: { valor: number; tam?: number }) {
  return (
    <span className="relative inline-flex flex-none items-center justify-center" style={{ width: tam, height: tam * 1.12 }} title={`Clase de Armadura ${valor}: lo que hay que igualar para pegarle`}>
      <svg viewBox="0 0 50 56" className="absolute inset-0 size-full" aria-hidden>
        <path d="M25 2 47 9v20c0 13-10 21-22 25C13 50 3 42 3 29V9z" fill="#e6eefa" stroke="#7f9cc4" strokeWidth="3" />
        <path d="M25 2 47 9v20c0 13-10 21-22 25z" fill="#d2e0f5" />
      </svg>
      <span className="relative -mt-1 leading-none font-extrabold text-cielo-tinta tabular-nums" style={{ fontSize: tam * 0.42 }}>
        <span className="sr-only">CA </span>
        {valor}
      </span>
    </span>
  );
}

export function Condicion({ id }: { id: string }) {
  const Icono = ICONO_CONDICION[id];
  return (
    <span className={`pastilla ${id === 'estable' ? 'fam-bosque' : id === 'muerto' || id === 'inconsciente' ? 'fam-rubi' : 'fam-brasa'}`}>
      {Icono && <Icono className="size-3.5!" />}
      <Termino id={id}>{id}</Termino>
    </span>
  );
}

function Fila({ a, atacar }: { a: Actor; atacar?: (a: Actor) => void }) {
  const fuera = a.pv <= 0;
  const muriendo = a.tipo === 'pj' && fuera && !a.condiciones.includes('estable') && !a.condiciones.includes('muerto');
  const hero = a.tipo === 'pj';
  return (
    <li
      aria-current={a.enTurno ? 'step' : undefined}
      className={`carta relative p-2.5 pr-3 transition-[border-color,box-shadow,opacity] duration-300 ${a.enTurno ? 'border-oro! shadow-[0_0_0_3px_var(--color-oro-claro)]' : hero ? '' : 'border-[#f0c3cb]! bg-[#fff8f8]!'} ${a.jugador?.ausente || (!hero && fuera) ? 'opacity-60' : ''}`}
      style={{ ['--jugador' as string]: a.color } as CSSProperties}
    >
      <div className="flex items-center gap-3">
        <Medalla a={a} tam={52} nombre={false} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <strong className={`truncate leading-tight ${hero ? 'tinta-jugador' : 'text-rubi-tinta'}`} title={a.nombre}>
              {a.nombre}
            </strong>
            {a.jugador?.anfitrion && <Crown className="size-4! text-[#c98a12]" aria-label="Anfitrión" />}
            {a.jugador && !a.jugador.conectado && <WifiOff className="size-3.5! text-tinta-3" aria-label="Desconectado" />}
          </div>
          <p className="truncate text-[0.8rem] leading-snug text-tinta-3">
            {hero ? `${clasePorId.get(a.clase ?? '')?.nombre ?? ''} ${a.nivel ?? ''} · ${a.jugador?.nombre ?? '?'}${a.soyYo ? ' (tú)' : ''}${a.jugador?.ausente ? ' · ausente' : ''}` : fuera ? 'Fuera de combate' : (a.criatura ?? 'Enemigo').replace(/^./, (x) => x.toUpperCase())}
          </p>
          <div className="mt-1">
            <BarraVida pv={a.pv} max={a.pvMax} temp={a.temp} />
          </div>
        </div>
        <EscudoCA valor={a.ca} />
      </div>
      {a.iniciativa !== undefined && (
        <span className={`absolute -top-2 -left-1.5 rounded-full border-2 border-white px-1.5 text-xs font-extrabold tabular-nums ${a.enTurno ? 'bg-oro text-oro-tinta' : 'bg-piedra text-white'}`} title="Iniciativa">
          {a.iniciativa}
        </span>
      )}
      {(a.enTurno || a.condiciones.some((c) => c !== 'muerto') || a.inspirado || a.concentracion) && (
        <div className="mt-2 flex flex-wrap gap-1">
          {a.enTurno && <span className="pastilla fam-oro font-extrabold">{a.soyYo ? '¡Es tu turno!' : 'Su turno'}</span>}
          {a.inspirado && (
            <span className="pastilla fam-oro" title="Puede tirar con ventaja una vez">
              <Sparkles className="size-3.5!" /> Inspiración
            </span>
          )}
          {a.concentracion && (
            <span className="pastilla fam-violeta" title="Si le pegan, tira para no perder el conjuro">
              <Brain className="size-3.5!" /> {conjuroPorId.get(a.concentracion)?.nombre ?? a.concentracion}
            </span>
          )}
          {a.condiciones.map((c) => (
            <Condicion key={c} id={c} />
          ))}
        </div>
      )}
      {muriendo && a.muerte && (
        <div className="aviso fam-rubi mt-2 flex items-center justify-between gap-2 px-2.5 py-1.5 text-sm font-bold" aria-label={`Salvaciones de muerte: ${a.muerte.exitos} éxitos, ${a.muerte.fallos} fallos`}>
          <Termino id="salvacion-muerte">Entre la vida y la muerte</Termino>
          <span className="flex flex-none gap-2" aria-hidden>
            <span className="flex gap-0.5">
              {[0, 1, 2].map((i) => (
                <Heart key={i} className={`size-4! ${i < a.muerte!.exitos ? 'fill-bosque text-bosque' : 'text-[#d9a5ae]'}`} />
              ))}
            </span>
            <span className="flex gap-0.5">
              {[0, 1, 2].map((i) => (
                <Skull key={i} className={`size-4! ${i < a.muerte!.fallos ? 'text-rubi' : 'text-[#d9a5ae]'}`} />
              ))}
            </span>
          </span>
        </div>
      )}
      {atacar && !hero && !fuera && (
        <button type="button" onClick={() => atacar(a)} className="boton boton-chico boton-secundario mt-2 w-full text-rubi-tinta">
          <Swords className="text-rubi" /> Atacar a {a.corto}
        </button>
      )}
    </li>
  );
}

/** Quiénes están y cómo van. En combate, en el orden en que les toca. */
export function Grupo({ estado, tocarEnemigo, sinTitulo }: { estado: EstadoSala; tocarEnemigo?: (a: Actor) => void; sinTitulo?: boolean }) {
  const { grupo, enemigos, orden } = actoresDe(estado);
  const c = estado.juego.combate;
  const sinPersonaje = estado.jugadores.filter((j) => !estado.personajes.some((p) => p.jugadorId === j.id));
  return (
    <div className="@container space-y-4">
      <section className="space-y-2.5">
        {!sinTitulo && (
          <h2 className={`titulo lanza text-[1.45rem] ${c ? 'text-rubi-tinta' : 'text-amb-tinta'}`}>
            {c ? (
              <span>
                <Termino id="iniciativa">Turnos</Termino> · ronda {c.ronda}
              </span>
            ) : (
              'El grupo'
            )}
          </h2>
        )}
        <ul className="grid items-start gap-2.5 @xl:grid-cols-2">
          {(orden ?? grupo).map((a) => (
            <Fila key={a.id} a={a} atacar={tocarEnemigo} />
          ))}
          {sinPersonaje.map((j) => (
            <li key={j.id} className="carta flex items-center gap-3 p-2.5">
              <Retrato nombre={j.nombre} color={j.color} />
              <div className="min-w-0 flex-1">
                <strong className="block truncate">{j.nombre}</strong>
                <span className="text-[0.8rem] text-tinta-3">Sin personaje todavía{j.conectado ? '' : ' · desconectado'}</span>
              </div>
            </li>
          ))}
        </ul>
      </section>
      {!orden && enemigos.length > 0 && (
        <section className="space-y-2.5">
          <h2 className="titulo lanza text-[1.45rem] text-rubi-tinta">Enemigos</h2>
          <ul className="grid items-start gap-2.5 @xl:grid-cols-2">
            {enemigos.map((a) => (
              <Fila key={a.id} a={a} atacar={tocarEnemigo} />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
