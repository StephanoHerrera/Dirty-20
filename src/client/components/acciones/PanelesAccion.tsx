import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Backpack, Brain, Coffee, Coins, Ear, Eye, EyeOff, Footprints, HeartPulse, Megaphone, MessageCircle, MessagesSquare, Moon, MoonStar, Orbit, PackageCheck, ScanEye, Search, ShieldAlert, Sparkles, VenetianMask, Vote, X, Zap } from 'lucide-react';
import { PREPARABLES, armaduraPorId, conjuroPorId, objetoPorId } from '../../../shared/contenido';
import { NOMBRE_RECURSO, conSigno, recursoUsado, recursosMaximos, type Personaje } from '../../../shared/personaje';
import type { EstadoJuego } from '../../../shared/juego';
import type { Actor } from '../../actores';
import { hojaDe } from '../../actores';
import type { Familia, Icono } from '../../iconos';
import { Boton } from '../../ui';
import { Medalla } from '../Medalla';

/*
 * Los paneles que se abren sobre la caja de texto. Cada uno arma la frase por ti con toques
 * («Ataco a Goblin 1 con mi daga») y la deja en la caja, para que la edites o la mandes tal cual.
 */

/** Marco de un panel: color, icono y título de lo que vas a hacer. */
export function Panel({ titulo, Icono, familia, cerrar, children }: { titulo: string; Icono: Icono; familia: Familia; cerrar: () => void; children: ReactNode }) {
  const marco = useRef<HTMLElement>(null);
  // Si arriba hay algo urgente (una tirada, un aviso), el panel recién abierto se acerca solo.
  useEffect(() => {
    marco.current?.scrollIntoView({ block: 'nearest' });
  }, []);
  return (
    <section ref={marco} className={`fam-${familia} anim-subir scroll-mt-6 overflow-hidden rounded-2xl border-2 bg-white`} style={{ borderColor: 'color-mix(in oklab, var(--f) 55%, #fff)' }} aria-label={titulo}>
      <header className="flex items-center gap-2 py-1.5 pr-1.5 pl-3" style={{ background: 'var(--f-claro)', color: 'var(--f-tinta)' }}>
        <Icono />
        <h3 className="titulo flex-1 text-xl">{titulo}</h3>
        <button type="button" onClick={cerrar} className="redondo size-9 hover:bg-white/70" aria-label="Cerrar">
          <X />
        </button>
      </header>
      <div className="space-y-3 p-3">{children}</div>
    </section>
  );
}

function Pregunta({ children }: { children: ReactNode }) {
  return <p className="mb-1.5 text-sm font-extrabold text-tinta-2">{children}</p>;
}

function Opcion({ elegida, onClick, children, nota, disabled }: { elegida?: boolean; onClick: () => void; children: ReactNode; nota?: ReactNode; disabled?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-pressed={elegida} className="carta-tocable px-3 py-2 text-[0.95rem] leading-tight font-bold">
      <span className="flex items-center gap-1.5">{children}</span>
      {nota && <span className="mt-0.5 block text-xs font-semibold text-tinta-3">{nota}</span>}
    </button>
  );
}

const Opciones = ({ children }: { children: ReactNode }) => <div className="flex flex-wrap gap-2 pb-1">{children}</div>;

function Objetivos({ actores, elegido, elegir }: { actores: Actor[]; elegido: string | null; elegir: (a: Actor) => void }) {
  return (
    <div className="deslizable -mx-3 flex gap-1 px-3 pt-1.5 pb-1">
      {actores.map((a) => (
        <button key={a.id} type="button" onClick={() => elegir(a)} aria-pressed={elegido === a.id} aria-label={a.nombre} className={`flex-none rounded-2xl border-2 px-1 pt-2 pb-1 transition-colors ${elegido === a.id ? 'border-amb bg-amb-claro' : 'border-transparent hover:bg-piedra-claro'}`}>
          <Medalla a={{ ...a, actuo: false, espera: false, enTurno: false }} tam={50} ancho={70} />
        </button>
      ))}
    </div>
  );
}

/** Cómo se nombra a alguien en la frase: «Goblin 1», «Tobi» o «mí». */
const aQuien = (a: Actor) => (a.soyYo ? 'mí' : a.corto);

/** «Ataco a Goblin 1 con mi daga». Sin objetivo queda abierta: «Ataco con mi daga a ». */
export function fraseAtaque(e?: Actor, arma?: { id: string; nombre: string }) {
  const con = arma ? ` con ${arma.id === 'sin-armas' ? 'mis puños' : `mi ${arma.nombre.toLowerCase()}`}` : '';
  return e ? `Ataco a ${e.corto}${con}` : `Ataco${con} a `;
}

export function PanelAtacar({ p, enemigos, inicial, componer }: { p?: Personaje; enemigos: Actor[]; inicial?: string; componer: (t: string, enfocar?: boolean) => void }) {
  const vivos = enemigos.filter((e) => e.pv > 0);
  const ataques = p ? hojaDe(p).ataques : [];
  const [objetivo, setObjetivo] = useState<string | null>(inicial ?? (vivos.length === 1 ? vivos[0].id : null));
  const [arma, setArma] = useState<string | null>(ataques[0]?.id ?? null);
  const armar = (o: string | null, a: string | null) =>
    componer(
      fraseAtaque(
        vivos.find((e) => e.id === o),
        ataques.find((x) => x.id === a),
      ),
      !vivos.length,
    );
  return (
    <>
      {vivos.length > 0 ? (
        <div>
          <Pregunta>¿A quién?</Pregunta>
          <Objetivos
            actores={vivos}
            elegido={objetivo}
            elegir={(e) => {
              setObjetivo(e.id);
              armar(e.id, arma);
            }}
          />
        </div>
      ) : (
        <p className="text-sm font-semibold text-tinta-2">No hay enemigos a la vista. Elige tu arma y escribe a quién o a qué atacas.</p>
      )}
      {ataques.length > 0 && (
        <div>
          <Pregunta>¿Con qué?</Pregunta>
          <Opciones>
            {ataques.map((a) => (
              <Opcion
                key={a.id}
                elegida={arma === a.id}
                nota={`${conSigno(a.bono)} para pegar · ${a.dano} de daño`}
                onClick={() => {
                  setArma(a.id);
                  armar(objetivo, a.id);
                }}
              >
                {a.nombre}
              </Opcion>
            ))}
          </Opciones>
        </div>
      )}
    </>
  );
}

/** Los recursos propios de la clase (furia, ki, tomar aliento…), sin los espacios de conjuro. */
export const talentosDe = (p: Personaje) => Object.entries(recursosMaximos(p)).filter(([r]) => !r.startsWith('espacio'));
export const conjurosListos = (p: Personaje) => [...p.trucos, ...(p.clase === 'mago' ? p.preparados : p.conjuros)].flatMap((id) => conjuroPorId.get(id) ?? []);

export function Gemas({ quedan, total }: { quedan: number; total: number }) {
  if (total > 6) return <span className="font-extrabold tabular-nums">{`${quedan}/${total}`}</span>;
  return (
    <span className="inline-flex gap-1" role="img" aria-label={`quedan ${quedan} de ${total}`}>
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={`size-2.5 rotate-45 rounded-[3px] ${i < quedan ? 'bg-violeta' : 'border-2 border-[#c9b9ee]'}`} />
      ))}
    </span>
  );
}

export function PanelMagia({ p, enemigos, aliados, componer }: { p: Personaje; enemigos: Actor[]; aliados: Actor[]; componer: (t: string) => void }) {
  const lista = conjurosListos(p);
  const max = recursosMaximos(p);
  const talentos = talentosDe(p);
  const niveles = [...new Set(lista.map((c) => c.nivel))].sort();
  const [conjuro, setConjuro] = useState<string | null>(null);
  const [objetivo, setObjetivo] = useState<string | null>(null);
  const c = conjuro ? conjuroPorId.get(conjuro) : undefined;
  const cura = c?.mecanica.tipo === 'curacion';
  const posibles = [...(cura ? [] : enemigos.filter((e) => e.pv > 0)), ...aliados, ...(cura ? enemigos.filter((e) => e.pv > 0) : [])];
  return (
    <>
      {niveles.map((n) => {
        const total = n ? (max[`espacio-${n}`] ?? 0) : 0;
        const quedan = n ? Math.max(0, total - recursoUsado(p, `espacio-${n}`)) : 1;
        // Un conjuro también se puede lanzar con un espacio de más nivel.
        const alcanza = !n || Object.keys(max).some((r) => r.startsWith('espacio-') && Number(r.slice(8)) >= n && max[r] - recursoUsado(p, r) > 0);
        return (
          <div key={n}>
            <Pregunta>
              <span className="flex items-center gap-2">
                {n ? `Nivel ${n}` : 'Trucos, sin límite'} {n > 0 && total > 0 && <Gemas quedan={quedan} total={total} />}
                {!alcanza && <span className="text-xs text-rubi">sin espacios: descansa para recuperarlos</span>}
              </span>
            </Pregunta>
            <Opciones>
              {lista
                .filter((x) => x.nivel === n)
                .map((x) => (
                  <Opcion
                    key={x.id}
                    elegida={conjuro === x.id}
                    disabled={!alcanza}
                    onClick={() => {
                      setConjuro(x.id);
                      setObjetivo(null);
                      componer(`Lanzo ${x.nombre}`);
                    }}
                  >
                    {x.mecanica.tipo === 'curacion' ? <HeartPulse className="text-bosque" /> : x.mecanica.dano ? <Zap className="text-rubi" /> : <Sparkles className="text-violeta" />}
                    {x.nombre}
                    {x.concentracion && <Brain className="size-4! text-violeta" aria-label="concentración" />}
                  </Opcion>
                ))}
            </Opciones>
          </div>
        );
      })}
      {c && posibles.length > 0 && (
        <div className="anim-subir">
          <Pregunta>¿A quién? (opcional)</Pregunta>
          <Objetivos
            actores={posibles}
            elegido={objetivo}
            elegir={(a) => {
              const quitar = objetivo === a.id;
              setObjetivo(quitar ? null : a.id);
              componer(quitar ? `Lanzo ${c.nombre}` : `Lanzo ${c.nombre} ${a.tipo === 'monstruo' ? 'contra' : 'sobre'} ${aQuien(a)}`);
            }}
          />
        </div>
      )}
      {talentos.length > 0 && (
        <div>
          <Pregunta>{lista.length ? 'También puedes usar' : 'Tus talentos'}</Pregunta>
          <Opciones>
            {talentos.map(([r, n]) => {
              const quedan = Math.max(0, n - recursoUsado(p, r));
              return (
                <Opcion key={r} disabled={!quedan} nota={<Gemas quedan={quedan} total={n} />} onClick={() => componer(`Uso ${NOMBRE_RECURSO[r].replace(/ \(PG\)$/, '')}`)}>
                  {NOMBRE_RECURSO[r]}
                </Opcion>
              );
            })}
          </Opciones>
        </div>
      )}
    </>
  );
}

export function PanelObjeto({ p, aliados, componer }: { p?: Personaje; aliados: Actor[]; componer: (t: string) => void }) {
  const [id, setId] = useState<string | null>(null);
  const cosas = (p?.equipo ?? []).filter((o) => !(armaduraPorId.has(o.id) && o.equipado));
  const o = cosas.find((x) => x.id === id);
  const cura = o && (objetoPorId.get(o.id)?.curacion || /poci[oó]n|curaci[oó]n/i.test(o.nombre));
  if (!cosas.length) return <p className="text-sm font-semibold text-tinta-2">Tu mochila está vacía.</p>;
  return (
    <>
      <Opciones>
        {cosas.map((x, i) => (
          <Opcion
            key={`${x.id}-${i}`}
            elegida={id === x.id}
            onClick={() => {
              setId(x.id);
              componer(`Uso ${x.nombre}`);
            }}
          >
            {x.nombre} {x.cantidad > 1 && <span className="text-tinta-3">×{x.cantidad}</span>}
          </Opcion>
        ))}
      </Opciones>
      {cura && (
        <div className="anim-subir">
          <Pregunta>¿En quién?</Pregunta>
          <Objetivos actores={aliados} elegido={null} elegir={(a) => componer(`Uso ${o.nombre} en ${aQuien(a)}`)} />
        </div>
      )}
    </>
  );
}

const BUSCAR: [string, Icono, string][] = [
  ['Busco trampas', Footprints, 'Busco trampas antes de avanzar'],
  ['Busco pistas', Search, 'Busco pistas en este lugar'],
  ['Escucho', Ear, 'Me quedo en silencio y escucho con atención'],
  ['Busco escondites', EyeOff, 'Busco puertas o escondites secretos'],
  ['Vigilo', Eye, 'Vigilo los alrededores por si alguien viene'],
  ['Examino algo…', ScanEye, 'Examino de cerca '],
];

export function PanelBuscar({ componer }: { componer: (t: string, enfocar?: boolean) => void }) {
  return (
    <Opciones>
      {BUSCAR.map(([t, I, frase]) => (
        <Opcion key={t} onClick={() => componer(frase, frase.endsWith(' '))}>
          <I className="text-turquesa" /> {t}
        </Opcion>
      ))}
    </Opciones>
  );
}

export function PanelDescansar({ componer }: { componer: (t: string) => void }) {
  return (
    <div className="grid gap-2.5 pb-1 sm:grid-cols-2">
      <Opcion onClick={() => componer('Propongo un descanso corto')} nota="Una hora. Cada quien recupera algo de vida y algunos talentos.">
        <Coffee className="text-brasa" /> Descanso corto
      </Opcion>
      <Opcion onClick={() => componer('Propongo un descanso largo para dormir')} nota="Ocho horas. Toda la vida, los conjuros y los talentos.">
        <Moon className="text-cielo" /> Descanso largo
      </Opcion>
    </div>
  );
}

export type Tono = 'Digo' | 'Susurro' | 'Grito' | 'Miento';
const TONOS: [Tono, Icono, string][] = [
  ['Digo', MessageCircle, 'normal'],
  ['Susurro', MoonStar, 'solo de cerca'],
  ['Grito', Megaphone, 'que todos oigan'],
  ['Miento', VenetianMask, 'ojalá te crean'],
];

export function PanelHablar({ tono, elegir }: { tono: Tono; elegir: (t: Tono) => void }) {
  return (
    <div>
      <Pregunta>Escribe abajo lo que dice tu personaje. ¿Cómo lo dice?</Pregunta>
      <Opciones>
        {TONOS.map(([t, I, nota]) => (
          <Opcion key={t} elegida={tono === t} onClick={() => elegir(t)} nota={nota}>
            <I className="text-cielo" /> {t}
          </Opcion>
        ))}
      </Opciones>
    </div>
  );
}

/* ---------- Más: lo que no se usa a cada rato ---------- */

export type Extra = 'votar' | 'giro' | 'preparado' | 'saltar' | 'fuera';

export function PanelMas({ juego, yo, hayVotacion, conPersonaje, yaFuera, abrir }: { juego: EstadoJuego; yo: string; hayVotacion: boolean; conPersonaje: boolean; yaFuera: boolean; abrir: (x: Extra) => void }) {
  const xs: { id: Extra; Icono: Icono; familia: Familia; titulo: string; texto: string; usado?: boolean; si: boolean }[] = [
    { id: 'votar', Icono: Vote, familia: 'cielo', titulo: 'Votar entre todos', texto: 'Lo que gane será la acción de todo el grupo.', si: conPersonaje && !hayVotacion },
    { id: 'giro', Icono: Orbit, familia: 'violeta', titulo: 'Giro del destino', texto: 'Un detalle que inventas se vuelve verdad.', usado: juego.sesion.giros.includes(yo), si: conPersonaje },
    { id: 'preparado', Icono: PackageCheck, familia: 'oro', titulo: 'Ya lo tenía preparado', texto: 'Paga ahora algo que traías desde antes.', usado: juego.sesion.preparados.includes(yo), si: conPersonaje },
    { id: 'fuera', Icono: MessagesSquare, familia: 'piedra', titulo: 'Hablar fuera del juego', texto: 'Para platicar con la mesa. El DM no lo lee.', si: conPersonaje && !yaFuera },
    { id: 'saltar', Icono: ShieldAlert, familia: 'rosa', titulo: 'Saltar esto', texto: 'Anónimo: si algo incomoda, el DM lo cambia.', si: conPersonaje },
  ];
  return (
    <div className="grid gap-2 pb-1 sm:grid-cols-2">
      {xs
        .filter((x) => x.si)
        .map((x) => (
          <button key={x.id} type="button" onClick={() => abrir(x.id)} disabled={x.usado} className={`carta-tocable fam-${x.familia} flex items-center gap-3 px-3 py-2`}>
            <span className="insignia size-10" aria-hidden>
              <x.Icono />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block leading-tight font-extrabold">{x.titulo}</span>
              <span className="block text-[0.8rem] leading-snug text-tinta-3">{x.usado ? 'Ya lo usaste en esta sesión.' : x.texto}</span>
            </span>
          </button>
        ))}
    </div>
  );
}

const TEXTOS = {
  giro: { ayuda: 'Una vez por sesión, agregas un detalle al mundo y el DM lo hace verdad. Cambia la historia, no las reglas: no te da objetos, oro ni éxitos.', ejemplo: '¡El tabernero es mi primo!', boton: 'Que así sea' },
  saltar: { ayuda: 'Es anónimo: nadie sabe quién lo pidió. El DM deja atrás la escena con naturalidad. Si quieres, di el tema para que no vuelva a salir.', ejemplo: 'Tema a evitar (opcional)', boton: 'Saltar' },
} as const;

/** Giro del destino o saltar esto: una explicación, una línea y listo. */
export function PanelFrase({ tipo, ocupado, enviar }: { tipo: 'giro' | 'saltar'; ocupado: boolean; enviar: (valor: string) => void }) {
  const [valor, setValor] = useState('');
  const t = TEXTOS[tipo];
  const listo = tipo === 'saltar' || valor.trim().length >= 3;
  return (
    <form
      className="space-y-2.5"
      onSubmit={(e) => {
        e.preventDefault();
        if (listo) enviar(valor.trim());
      }}
    >
      <p className="text-sm font-semibold text-tinta-2">{t.ayuda}</p>
      <input value={valor} onChange={(e) => setValor(e.target.value)} maxLength={tipo === 'giro' ? 200 : 60} placeholder={t.ejemplo} aria-label={tipo === 'giro' ? 'Giro del destino' : 'Tema a evitar'} className="campo" />
      <Boton type="submit" variante="familia" className="w-full" disabled={ocupado || !listo}>
        {t.boton}
      </Boton>
    </form>
  );
}

export function PanelPreparado({ oro, ocupado, enviar }: { oro: number; ocupado: boolean; enviar: (objeto: string) => void }) {
  const [valor, setValor] = useState('');
  const elegido = PREPARABLES.find((o) => o.id === valor);
  return (
    <div className="space-y-2.5">
      <p className="text-sm font-semibold text-tinta-2">Una vez por sesión, pagas ahora algo que compraste antes de salir (hasta 50 po).</p>
      <p className="pastilla fam-oro">
        <Coins className="size-4!" /> Tienes {oro} po
      </p>
      <select value={valor} onChange={(e) => setValor(e.target.value)} aria-label="Qué compraste" className="campo">
        <option value="">Elige qué compraste…</option>
        {PREPARABLES.map((o) => (
          <option key={o.id} value={o.id} disabled={o.precio.po > oro}>
            {o.nombre}
            {o.precio.cantidad > 1 ? ` (×${o.precio.cantidad})` : ''} · {o.precio.po} po
          </option>
        ))}
      </select>
      <Boton className="w-full" disabled={ocupado || !elegido} onClick={() => enviar(valor)}>
        <Backpack /> {elegido ? `Pagar ${elegido.precio.po} po` : 'Pagar'}
      </Boton>
    </div>
  );
}
