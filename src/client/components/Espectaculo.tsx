import { useEffect, useMemo, useState } from 'react';
import qrcode from 'qrcode-generator';
import { Check, Compass, Flame, Hourglass, MapPin, MessageCircle, Plus, QrCode, Search, ShieldAlert, Skull, Sprout, Swords, Target, WifiOff, X } from 'lucide-react';
import type { EstadoSala } from '../../shared/types';
import { DIFICULTADES, ENFOQUES } from '../../shared/juego';
import { clasePorId } from '../../shared/contenido';
import type { Familia, Icono } from '../iconos';
import { Boton } from '../ui';
import { EnlaceInvitacion, Invitar } from './Escenario';
import { Retrato } from './Medalla';

export { DadoAnimado, type TiradaEnPantalla } from './Dados';

/* ---------- Título de capítulo al cambiar de lugar ---------- */

export function TituloCapitulo({ lugar, objetivo, cerrar }: { lugar: string; objetivo: string; cerrar: () => void }) {
  useEffect(() => {
    const t = setTimeout(cerrar, 3400);
    return () => clearTimeout(t);
  }, [lugar]);
  return (
    <div className="pointer-events-none fixed inset-x-0 top-[24%] z-30 flex justify-center px-4" role="status">
      <div className="anim-capitulo barra-mesa rounded-3xl border-4 border-white px-8 py-5 text-center shadow-[0_24px_60px_-20px_rgb(44_37_54/0.7)]">
        <p className="flex items-center justify-center gap-1.5 font-bold opacity-90">
          <MapPin /> Llegan a un lugar nuevo
        </p>
        <p className="titulo text-4xl font-bold text-balance sm:text-5xl">{lugar}</p>
        {objetivo && (
          <p className="mt-1.5 flex items-center justify-center gap-1.5 font-semibold">
            <Target /> {objetivo}
          </p>
        )}
      </div>
    </div>
  );
}

/** Empieza un combate: dos espadas se cruzan. */
export function AnuncioCombate({ cerrar }: { cerrar: () => void }) {
  useEffect(() => {
    const t = setTimeout(cerrar, 1900);
    return () => clearTimeout(t);
  }, []);
  const espada = 'M12 1.500 14.600 5v11.500h2.900v2.200h-4.200v3.800h-2.600v-3.800H6.500v-2.200h2.900V5z';
  return (
    <div className="anim-aparecer pointer-events-none fixed inset-0 z-40 flex flex-col items-center justify-center bg-[radial-gradient(circle_at_50%_45%,rgb(180_35_58/0.55),rgb(180_35_58/0.9))] text-white" role="status">
      <div className="relative size-44 sm:size-56" aria-hidden>
        {(['izq', 'der'] as const).map((l) => (
          <span key={l} className={`anim-espada-${l} absolute inset-0`}>
            <svg viewBox="0 0 24 24" className="size-full drop-shadow-[0_6px_10px_rgb(0_0_0/0.35)]" style={{ transform: `rotate(${l === 'izq' ? 45 : -45}deg)` }}>
              <path d={espada} fill="#fff" />
              <path d="M12 1.500 14.600 5v11.500H12z" fill="#ffd9de" />
              <path d="M6.500 16.500h11v2.200h-11zM10.700 18.700h2.600v3.800h-2.600z" fill="#f3b431" />
            </svg>
          </span>
        ))}
      </div>
      <p className="titulo anim-caer text-6xl font-extrabold [animation-delay:0.25s] sm:text-7xl">¡Combate!</p>
    </div>
  );
}

/* ---------- Código QR ---------- */

export function CodigoQR({ texto, tam = 156 }: { texto: string; tam?: number }) {
  const celdas = useMemo(() => {
    const qr = qrcode(0, 'M');
    qr.addData(texto);
    qr.make();
    const n = qr.getModuleCount();
    const xs: [number, number][] = [];
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) xs.push([x, y]);
    return { n, xs };
  }, [texto]);
  const m = 2; // margen blanco
  return (
    <svg viewBox={`0 0 ${celdas.n + m * 2} ${celdas.n + m * 2}`} width={tam} height={tam} role="img" aria-label="Código QR del enlace de invitación" shapeRendering="crispEdges" className="rounded-2xl border-2 border-linea-2">
      <rect width="100%" height="100%" fill="#fff" />
      {celdas.xs.map(([x, y]) => (
        <rect key={`${x}-${y}`} x={x + m} y={y + m} width="1" height="1" fill="#2c2536" />
      ))}
    </svg>
  );
}

/** Invitar con enlace o con código QR. En su propia ventana el código ya se ve; en la sala se abre al tocarlo. */
export function InvitarConQR({ enlace, enVentana }: { enlace: string; enVentana?: boolean }) {
  const [verQR, setVerQR] = useState(false);
  if (enVentana)
    return (
      <div className="space-y-4">
        <EnlaceInvitacion enlace={enlace} />
        <div className="carta flex flex-col items-center gap-3 p-4 text-center">
          <CodigoQR texto={enlace} tam={200} />
          <p className="max-w-72 text-[0.95rem] text-tinta-2">Quien esté contigo lo escanea con la cámara del celular y entra directo a tu mesa.</p>
        </div>
      </div>
    );
  return (
    <Invitar enlace={enlace}>
      <button type="button" className="flex items-center gap-1.5 text-sm font-extrabold text-amb-tinta underline underline-offset-2" onClick={() => setVerQR((x) => !x)} aria-expanded={verQR}>
        <QrCode /> {verQR ? 'Ocultar código QR' : 'Mostrar código QR'}
      </button>
      {verQR && (
        <div className="anim-subir flex flex-wrap items-center gap-4 pt-1">
          <CodigoQR texto={enlace} />
          <p className="min-w-0 flex-1 basis-40 text-sm text-tinta-2">Quien esté contigo lo escanea con la cámara del celular y entra directo a tu mesa.</p>
        </div>
      )}
    </Invitar>
  );
}

/* ---------- Sala de espera ---------- */

/**
 * Antes de empezar: quién llegó, con qué personaje y si ya está listo. El anfitrión ve el enlace y el
 * código QR para invitar.
 */
export function SalaEspera({
  estado,
  enlace,
  marcarListo,
  ajustarSesion,
}: {
  estado: EstadoSala;
  enlace: string | null;
  marcarListo: (v: boolean) => void;
  ajustarSesion?: (datos: Record<string, unknown>) => Promise<{ ok: boolean; error?: string }>;
}) {
  const yo = estado.jugadores.find((j) => j.id === estado.yo);
  const presentes = estado.jugadores.filter((j) => j.conectado && !j.ausente);
  const listos = presentes.filter((j) => j.listo).length;
  return (
    <div className="space-y-3">
      <section className="carta space-y-3 p-4" aria-label="Sala de espera">
        <div className="fam-brasa flex items-center gap-3">
          <span className="insignia size-10 rounded-xl text-lg" aria-hidden>
            <Flame />
          </span>
          <h2 className="min-w-0 flex-1">
            <span className="titulo block text-[1.6rem]">Alrededor de la fogata</span>
            <span className="text-sm font-bold text-tinta-3">
              {listos} de {presentes.length} listos
            </span>
          </h2>
        </div>
        <ul className="grid gap-2 sm:grid-cols-2">
          {estado.jugadores.map((j) => {
            const pj = estado.personajes.find((p) => p.jugadorId === j.id)?.personaje;
            const [Icono, familia, t]: [Icono, Familia, string] = j.listo ? [Check, 'bosque', 'Listo'] : j.conectado ? [Hourglass, 'oro', 'Preparándose'] : [WifiOff, 'piedra', 'Desconectado'];
            return (
              <li key={j.id} className={`flex items-center gap-3 rounded-2xl border-2 px-2.5 py-2 transition-colors ${j.listo ? 'border-[#a8dcbc] bg-bosque-claro' : 'border-linea bg-white'} ${j.conectado ? '' : 'opacity-60'}`}>
                <Retrato nombre={pj?.nombre ?? j.nombre} color={j.color} imagen={pj?.identidad.imagen} clase={pj?.clase} />
                <div className="min-w-0 flex-1 leading-tight">
                  <p className="truncate font-extrabold">
                    {j.nombre}
                    {j.id === estado.yo ? ' (tú)' : ''}
                  </p>
                  <p className="truncate text-[0.82rem] text-tinta-3">{pj ? `${pj.nombre} · ${clasePorId.get(pj.clase)?.nombre ?? ''}` : 'Sin personaje todavía'}</p>
                </div>
                <span className={`fam-${familia} insignia size-8 rounded-full`} title={t} role="img" aria-label={t}>
                  <Icono />
                </span>
              </li>
            );
          })}
        </ul>
        {yo && (
          <Boton variante={yo.listo ? 'secundario' : 'familia'} className="fam-bosque w-full" onClick={() => marcarListo(!yo.listo)}>
            {yo.listo ? <X /> : <Check />} {yo.listo ? 'Ya no estoy listo' : 'Estoy listo'}
          </Boton>
        )}
      </section>
      {enlace && <InvitarConQR enlace={enlace} />}
      {ajustarSesion && (
        <section className="carta p-4">
          <SesionCeroPanel estado={estado} ajustar={ajustarSesion} />
        </section>
      )}
    </div>
  );
}

/* ---------- Sesión cero ---------- */

const DIFICULTAD: Record<(typeof DIFICULTADES)[number], [string, string, Icono, Familia]> = {
  tranquila: ['Tranquila', 'Nadie muere. Ideal para quien empieza.', Sprout, 'bosque'],
  heroica: ['Heroica', 'Riesgo real pero justo.', Swords, 'cielo'],
  letal: ['Letal', 'Los enemigos no perdonan.', Skull, 'rubi'],
};
const ENFOQUE: Record<(typeof ENFOQUES)[number], [string, Icono, Familia]> = {
  combate: ['Combate', Swords, 'rubi'],
  misterio: ['Misterio', Search, 'turquesa'],
  charla: ['Charla', MessageCircle, 'cielo'],
  exploracion: ['Exploración', Compass, 'bosque'],
};
const SUGERENCIAS_EVITAR = ['Arañas', 'Violencia muy gráfica', 'Daño a niños', 'Daño a animales', 'Terror intenso', 'Temas sexuales'];

/**
 * Lo que acuerda el grupo antes de jugar. La dificultad y el enfoque los elige el anfitrión;
 * cualquiera agrega temas a evitar y nadie sabe quién fue.
 */
export function SesionCeroPanel({
  estado,
  ajustar,
  titulo = 'Antes de empezar, pónganse de acuerdo',
}: {
  estado: EstadoSala;
  ajustar: (datos: Record<string, unknown>) => Promise<{ ok: boolean; error?: string }>;
  /** null: sin título (dentro del menú del anfitrión). */
  titulo?: string | null;
}) {
  const s = estado.juego.sesionCero;
  const esAnfitrion = estado.campana.anfitrionId === estado.yo;
  const [tema, setTema] = useState('');
  const [error, setError] = useState<string | null>(null);
  const pedir = async (datos: Record<string, unknown>) => {
    const r = await ajustar(datos);
    setError(r.ok ? null : (r.error ?? 'No se pudo guardar'));
    return r.ok;
  };
  const agregar = async (t: string) => {
    if (t.trim() && (await pedir({ agregarEvitar: t.trim() }))) setTema('');
  };
  return (
    <div className="space-y-4" aria-label="Sesión cero">
      {titulo && (
        <h3 className="fam-turquesa flex items-center gap-3">
          <span className="insignia size-10 rounded-xl text-lg" aria-hidden>
            <Compass />
          </span>
          <span className="titulo text-[1.45rem]">{titulo}</span>
        </h3>
      )}

      <fieldset>
        <legend className="mb-1.5 font-extrabold">Dificultad {!esAnfitrion && <span className="text-sm font-bold text-tinta-3">(la elige el anfitrión)</span>}</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {DIFICULTADES.map((d) => {
            const [nombre, texto, I, familia] = DIFICULTAD[d];
            return (
              <button key={d} type="button" disabled={!esAnfitrion} aria-pressed={s.dificultad === d} onClick={() => void pedir({ dificultad: d })} className={`carta-tocable fam-${familia} flex items-center gap-2.5 px-3 py-2.5 ${s.dificultad === d ? 'opacity-100!' : ''}`}>
                <span className="insignia size-9" aria-hidden>
                  <I />
                </span>
                <span className="leading-tight">
                  <strong className="block">{nombre}</strong>
                  <span className="text-[0.8rem] text-tinta-3">{texto}</span>
                </span>
              </button>
            );
          })}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-1.5 font-extrabold">¿Qué les gusta más? {!esAnfitrion && <span className="text-sm font-bold text-tinta-3">(lo elige el anfitrión)</span>}</legend>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(9.5rem,1fr))] gap-2">
          {ENFOQUES.map((e) => {
            const activo = s.enfoque.includes(e);
            const [nombre, I, familia] = ENFOQUE[e];
            return (
              <button key={e} type="button" disabled={!esAnfitrion} aria-pressed={activo} onClick={() => void pedir({ enfoque: activo ? s.enfoque.filter((x) => x !== e) : [...s.enfoque, e] })} className={`carta-tocable fam-${familia} flex min-w-0 items-center gap-2 px-2.5 py-2 text-[0.95rem] font-extrabold ${activo ? 'opacity-100!' : ''}`}>
                <I style={{ color: 'var(--f)' }} /> <span className="truncate">{nombre}</span>
              </button>
            );
          })}
        </div>
      </fieldset>

      <div className="aviso fam-rosa space-y-2.5 p-3">
        <p className="flex items-start gap-2 leading-tight font-extrabold">
          <ShieldAlert className="mt-0.5" />
          <span>
            Temas a evitar <span className="block text-[0.82rem] font-semibold">Anónimo: nadie sabe quién los puso, y el DM los respeta.</span>
          </span>
        </p>
        {s.evitar.length > 0 && (
          <ul className="flex flex-wrap gap-1.5">
            {s.evitar.map((t, i) => (
              <li key={t} className="anim-brotar flex items-center gap-1 rounded-full bg-rosa py-0.5 pr-1 pl-3 text-sm font-bold text-white">
                {t}
                {esAnfitrion ? (
                  <button type="button" onClick={() => void pedir({ quitarEvitar: i })} className="redondo size-6 hover:bg-white/25" aria-label={`Quitar ${t}`}>
                    <X className="size-3.5!" />
                  </button>
                ) : (
                  <span className="w-1.5" />
                )}
              </li>
            ))}
          </ul>
        )}
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void agregar(tema);
          }}
        >
          <input value={tema} onChange={(e) => setTema(e.target.value)} maxLength={60} placeholder="Algo que prefieran no ver…" aria-label="Tema a evitar" className="campo min-w-0 flex-1" />
          <Boton type="submit" variante="familia" disabled={!tema.trim()}>
            Agregar
          </Boton>
        </form>
        <div className="flex flex-wrap gap-1.5">
          {SUGERENCIAS_EVITAR.filter((x) => !s.evitar.some((y) => y.toLowerCase() === x.toLowerCase())).map((x) => (
            <button key={x} type="button" onClick={() => void agregar(x)} className="inline-flex items-center gap-1 rounded-full border-2 border-[#efb7d0] bg-white px-2.5 py-0.5 text-sm font-bold text-rosa-tinta hover:border-rosa">
              <Plus className="size-3.5!" /> {x}
            </button>
          ))}
        </div>
      </div>
      {error && (
        <p role="alert" className="font-bold text-rubi">
          {error}
        </p>
      )}
    </div>
  );
}

