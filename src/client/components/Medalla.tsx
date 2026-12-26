import { useState, type CSSProperties } from 'react';
import { Brain, Check, Ellipsis, Skull, Sparkles, UserRound } from 'lucide-react';
import { urlImagen } from '../api';
import { useCambio, type Actor } from '../actores';
import { ICONO_CLASE, ICONO_CONDICION, ICONO_CRIATURA } from '../iconos';

/* ---------- Escudo y retrato ---------- */

/** Particiones de heráldica: cada héroe sin retrato tiene su propio escudo. */
const PARTICIONES = ['M50 0h50v100H50z', 'M0 0h100L0 100z', 'M0 100 50 45l50 55z', 'M0 50h100v50H0z', 'M50 0h50v50H50zM0 50h50v50H0z', 'M0 0h100L50 62z', 'M34 0h32v100H34z', 'M0 34h100v32H0z'];
const semilla = (s: string) => [...s].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);

export function Escudo({ nombre, clase, criatura }: { nombre: string; clase?: string; criatura?: string }) {
  const Icono = (clase && ICONO_CLASE[clase]) || (criatura && ICONO_CRIATURA[criatura]) || null;
  const iniciales = nombre
    .split(/\s+/)
    .filter((w) => /^\p{L}/u.test(w))
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();
  return (
    <span className="escudo relative flex size-full items-center justify-center text-white" aria-hidden>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full">
        <path d={PARTICIONES[semilla(nombre) % PARTICIONES.length]} fill="#fff" fillOpacity=".2" />
      </svg>
      {Icono ? <Icono className="relative size-[54%]! drop-shadow-[0_1px_1px_rgb(0_0_0/0.35)]" /> : <span className="titulo relative text-[length:inherit]">{iniciales || <UserRound />}</span>}
    </span>
  );
}

/** Retrato redondo de un personaje: su imagen, o su escudo con el icono de su clase. */
export function Retrato({ nombre, color = '#8a7fa0', tam = 'md', imagen, clase }: { nombre: string; color?: string; tam?: 'sm' | 'md' | 'lg'; imagen?: string; clase?: string }) {
  const [fallo, setFallo] = useState(false);
  const t = { sm: 'size-10 text-sm', md: 'size-12 text-lg', lg: 'size-18 text-3xl' }[tam];
  return (
    <span className={`block shrink-0 overflow-hidden rounded-full border-[3px] bg-white ${t}`} style={{ ['--jugador' as string]: color, borderColor: `color-mix(in oklab, ${color} 82%, #2c2536)` } as CSSProperties}>
      {imagen && !fallo ? <img src={urlImagen(imagen, true)} alt="" onError={() => setFallo(true)} className="size-full object-cover" /> : <Escudo nombre={nombre} clase={clase} />}
    </span>
  );
}

/* ---------- Medalla: la ficha de cada quien en la escena ---------- */

const colorVida = (pct: number) => (pct > 50 ? '#35a867' : pct > 25 ? '#f0a51f' : '#d8324a');

/**
 * Ficha con anillo de vida. Los héroes van en círculo y los enemigos en hexágono, para distinguirlos
 * por la forma y no solo por el color. Si cambia la vida, el número flota encima.
 */
export function Medalla({ a, tam = 56, ancho, nombre = true, onClick, titulo }: { a: Actor; tam?: number; /** Ancho total con el nombre. */ ancho?: number; nombre?: boolean; onClick?: () => void; titulo?: string }) {
  const total = ancho ?? Math.max(tam, nombre ? 58 : tam);
  const [fallo, setFallo] = useState(false);
  const cambio = useCambio(a.pv);
  const pct = a.pvMax ? Math.max(0, Math.min(100, (a.pv / a.pvMax) * 100)) : 0;
  const fuera = a.pv <= 0;
  const muerto = a.condiciones.includes('muerto') || (a.tipo === 'monstruo' && fuera);
  const condiciones = a.condiciones.filter((c) => c !== 'muerto' && ICONO_CONDICION[c]);
  const Condicion = condiciones[0] && ICONO_CONDICION[condiciones[0]];
  const anillo = a.tipo === 'pj' ? <circle cx="50" cy="50" r="45" /> : <path d="M50 4 90 27v46L50 96 10 73V27z" />;
  const forma = a.tipo === 'pj' ? 'circle(50%)' : 'polygon(50% 0, 94% 25%, 94% 75%, 50% 100%, 6% 75%, 6% 25%)';
  const desconectado = a.jugador && (!a.jugador.conectado || a.jugador.ausente);
  const estado = [
    `${a.pv} de ${a.pvMax} puntos de golpe`,
    ...a.condiciones,
    a.enTurno && 'es su turno',
    a.espera && 'se espera su acción',
    a.actuo && 'ya actuó',
    a.jugador?.ausente ? 'ausente' : desconectado && 'desconectado',
  ].filter(Boolean);
  const Etiqueta = onClick ? 'button' : 'span';
  // Con las fichas pegadas, las insignias se quedan dentro para no encimarse con la de junto.
  const orilla = total - tam < 8 ? 0 : -4;
  return (
    <Etiqueta
      {...(onClick ? { type: 'button' as const, onClick } : {})}
      title={titulo ?? a.nombre}
      aria-label={`${a.nombre}: ${estado.join(', ')}`}
      className={`relative flex flex-none flex-col items-center ${onClick ? 'cursor-pointer transition-transform hover:-translate-y-0.5 active:scale-95' : ''}`}
      style={{ ['--jugador' as string]: a.color, width: total } as CSSProperties}
    >
      <span className={`relative block ${cambio && cambio.delta < 0 ? 'anim-sacudir' : ''}`} style={{ width: tam, height: tam }}>
        {a.enTurno && <span className="halo absolute inset-0 rounded-full" aria-hidden />}
        <svg viewBox="0 0 100 100" className="absolute inset-0 size-full drop-shadow-[0_3px_5px_rgb(44_37_54/0.4)]" aria-hidden>
          <g fill="#fff" stroke="#fff" strokeWidth="10">
            {anillo}
          </g>
          {a.enTurno && (
            <g fill="none" stroke="#f3b431" strokeWidth="13">
              {anillo}
            </g>
          )}
          <g fill="none" stroke={fuera ? '#b8b0c4' : '#e4dfeb'} strokeWidth="6.500">
            {anillo}
          </g>
          {a.tipo === 'pj' ? (
            <circle cx="50" cy="50" r="45" fill="none" stroke={colorVida(pct)} strokeWidth="6.500" strokeLinecap="round" pathLength="100" strokeDasharray={`${pct} 100`} transform="rotate(-90 50 50)" className="transition-[stroke-dasharray,stroke] duration-700" opacity={pct ? 1 : 0} />
          ) : (
            <path d="M50 4 90 27v46L50 96 10 73V27z" fill="none" stroke={colorVida(pct)} strokeWidth="6.500" strokeLinejoin="round" pathLength="100" strokeDasharray={`${pct} 100`} className="transition-[stroke-dasharray,stroke] duration-700" opacity={pct ? 1 : 0} />
          )}
        </svg>
        <span className={`absolute inset-[11%] overflow-hidden transition-[filter,opacity] duration-500 ${muerto ? 'opacity-45 grayscale' : desconectado || fuera ? 'opacity-70 grayscale-[0.7]' : ''}`} style={{ clipPath: forma, fontSize: tam * 0.3 }}>
          {a.imagen && !fallo ? <img src={urlImagen(a.imagen, true)} alt="" onError={() => setFallo(true)} className="size-full object-cover" /> : <Escudo nombre={a.nombre} clase={a.clase} criatura={a.tipo === 'monstruo' ? (a.criatura ?? 'humanoide') : undefined} />}
        </span>
        {fuera && (
          <span className="absolute inset-0 flex items-center justify-center text-white" aria-hidden>
            <Skull className="size-[46%]! drop-shadow-[0_1px_3px_rgb(0_0_0/0.8)]" />
          </span>
        )}
        {!fuera && Condicion && (
          <span className="absolute -top-1 flex h-[1.35rem] items-center rounded-full border-2 border-white bg-brasa px-0.5 text-[0.7rem] font-extrabold text-white" style={{ left: orilla }} aria-hidden>
            <Condicion className="size-3.5!" />
            {condiciones.length > 1 && <span className="pr-0.5">{condiciones.length}</span>}
          </span>
        )}
        {(a.inspirado || a.concentracion) && (
          <span className={`absolute bottom-[-2px] flex size-[1.35rem] items-center justify-center rounded-full border-2 border-white ${a.inspirado ? 'bg-oro text-oro-tinta' : 'bg-violeta text-white'}`} style={{ left: orilla }} aria-hidden>
            {a.inspirado ? <Sparkles className="size-3!" /> : <Brain className="size-3!" />}
          </span>
        )}
        {(a.actuo || a.espera) && (
          <span className={`anim-brotar absolute bottom-[-2px] flex size-[1.35rem] items-center justify-center rounded-full border-2 border-white ${a.espera ? 'bg-oro text-oro-tinta' : 'bg-bosque text-white'}`} style={{ right: orilla }} aria-hidden>
            {a.espera ? <Ellipsis className="size-3.5!" /> : <Check className="size-3! stroke-[3.5]" />}
          </span>
        )}
        {cambio && (
          <span key={cambio.clave} className={`anim-numero titulo pointer-events-none absolute top-0 left-1/2 z-10 text-3xl font-extrabold whitespace-nowrap [text-shadow:0_0_4px_#fff,0_0_2px_#fff,0_0_8px_#fff] ${cambio.delta < 0 ? 'text-rubi' : 'text-bosque'}`} aria-hidden>
            {cambio.delta > 0 ? `+${cambio.delta}` : `−${-cambio.delta}`}
          </span>
        )}
      </span>
      {nombre && (
        <span className={`mt-1 flex max-w-full rounded-full leading-[1.15rem] font-extrabold ${total < 50 ? 'px-0.5 text-[0.62rem] tracking-tight' : 'px-1.5 text-[0.72rem]'} ${a.enTurno ? 'bg-oro text-oro-tinta' : 'bg-white/90 text-tinta'}`}>
          {/* «Goblin 2»: si no cabe, se corta la palabra, nunca el número. */}
          <span className="min-w-0 truncate">{a.corto.replace(/\s+\d+$/, '')}</span>
          <span className="flex-none whitespace-pre">{a.corto.match(/\s+\d+$/)?.[0]}</span>
        </span>
      )}
    </Etiqueta>
  );
}

/* ---------- Barra de vida ---------- */

export function BarraVida({ pv, max, temp = 0, numeros = true }: { pv: number; max: number; temp?: number; numeros?: boolean }) {
  const pct = max ? Math.max(0, Math.min(100, (pv / max) * 100)) : 0;
  return (
    <div className="flex items-center gap-2">
      <div className="relative h-3 min-w-0 flex-1 overflow-hidden rounded-full bg-[#e4dfeb]" role="meter" aria-valuemin={0} aria-valuemax={max} aria-valuenow={pv} aria-label="Puntos de golpe">
        <div className="absolute inset-0 origin-left rounded-full transition-[transform,background-color] duration-700" style={{ transform: `scaleX(${pct / 100})`, background: colorVida(pct) }} />
        <div className="absolute inset-x-0 top-0 h-1/2 bg-white/25" />
      </div>
      {numeros && (
        <span className="flex-none text-sm font-extrabold tabular-nums">
          {pv}
          <span className="font-bold text-tinta-3">/{max}</span>
          {!!temp && <span className="text-cielo"> +{temp}</span>}
        </span>
      )}
    </div>
  );
}
