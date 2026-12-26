import { useState, type ReactNode } from 'react';
import { Amphora, Backpack, BookMarked, BookOpenText, Brain, Coins, Feather, Flame, FlaskRound, Gem, HeartPulse, MapPin, Package, Ruler, ScrollText, Search, Shield, Shirt, Sparkles, Sword, Target, UserRound, WandSparkles, Zap } from 'lucide-react';
import { conjuroPorId, objetoPorId, armaPorId, armaduraPorId, type Conjuro } from '../../shared/contenido';
import { NOMBRE_RECURSO, recursoUsado, recursosMaximos, type ObjetoInventario, type Personaje } from '../../shared/personaje';
import type { EstadoJuego } from '../../shared/juego';
import { urlImagen } from '../api';
import type { Familia, Icono } from '../iconos';
import { Boton } from '../ui';
import { Gemas } from './acciones/PanelesAccion';
import { Termino } from './Termino';

function Vacio({ Icono, titulo, children }: { Icono: Icono; titulo: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-10 text-center text-tinta-2">
      <span className="insignia fam-amb size-16 rounded-3xl text-3xl opacity-90" aria-hidden>
        <Icono />
      </span>
      <p className="titulo text-2xl text-tinta">{titulo}</p>
      {children && <p className="max-w-xs text-[0.95rem]">{children}</p>}
    </div>
  );
}

const SinPersonaje = () => <Vacio Icono={UserRound} titulo="Aún no tienes personaje">Elige o crea uno en «Hoja».</Vacio>;

/* ---------- Mochila ---------- */

function tipoDe(o: ObjetoInventario): [Icono, Familia] {
  if (armaPorId.has(o.id)) return [Sword, 'rubi'];
  const a = armaduraPorId.get(o.id);
  if (a) return [a.tipo === 'escudo' ? Shield : Shirt, 'cielo'];
  const t = `${o.id} ${o.nombre}`.toLowerCase();
  if (/poci|elixir|frasco|aceite|kit|herbol/.test(t)) return [FlaskRound, 'bosque'];
  if (/libro|diario|pergamino|mapa|carta/.test(t)) return [ScrollText, 'turquesa'];
  if (/antorcha|linterna|vela/.test(t)) return [Flame, 'brasa'];
  if (/canalizador|simbolo|símbolo|componentes|varita|amuleto|anillo/.test(t)) return [WandSparkles, 'violeta'];
  if (/paquete|mochila|saco/.test(t)) return [Backpack, 'oro'];
  if (/trofeo|gema|joya|insignia|rosario|moneda/.test(t)) return [Gem, 'oro'];
  // Lo que no viene del catálogo lo dio el DM: es especial.
  return o.id.startsWith('x-') ? [Amphora, 'oro'] : [Package, 'piedra'];
}

export function Inventario({ p, usar }: { p?: Personaje; usar?: (frase: string) => void }) {
  if (!p) return <SinPersonaje />;
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 rounded-2xl bg-gradient-to-br from-[#ffe08a] to-oro px-4 py-3 text-oro-tinta shadow-[0_3px_0_#c98a12]">
        <Coins className="size-9!" aria-hidden />
        <p className="leading-tight font-bold">
          <strong className="titulo block text-3xl">{p.oro} po</strong>
          <Termino id="oro">piezas de oro</Termino>
        </p>
      </div>
      {p.equipo.length === 0 && <Vacio Icono={Backpack} titulo="Tu mochila está vacía" />}
      <ul className="space-y-2">
        {p.equipo.map((o, i) => {
          const desc = o.descripcion ?? objetoPorId.get(o.id)?.descripcion;
          const arma = armaPorId.get(o.id);
          const armadura = armaduraPorId.get(o.id);
          const [Icono, familia] = tipoDe(o);
          return (
            <li key={`${o.id}-${i}`} className={`carta fam-${familia} flex items-start gap-3 p-2.5`}>
              {o.imagen ? (
                <img src={urlImagen(o.imagen, true)} alt="" className="size-12 flex-none rounded-xl object-cover" onError={(e) => (e.currentTarget.style.display = 'none')} />
              ) : (
                <span className="insignia size-11 rounded-xl text-xl" aria-hidden>
                  <Icono />
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p className="leading-tight font-extrabold">
                  {o.nombre}
                  {o.cantidad > 1 && <span className="text-tinta-3"> × {o.cantidad}</span>}
                  {o.equipado && <span className="pastilla fam-cielo ml-1.5">puesto</span>}
                </p>
                {(desc || arma || armadura) && (
                  <p className="mt-0.5 text-[0.82rem] leading-snug text-tinta-3">
                    {arma && `${arma.dano} ${arma.tipoDano}${arma.alcance ? ` · alcance ${arma.alcance}` : ''}. `}
                    {armadura && (armadura.tipo === 'escudo' ? '+2 a la CA. ' : `CA ${armadura.ca} (${armadura.tipo}). `)}
                    {desc}
                  </p>
                )}
              </div>
              {usar && !o.equipado && (
                <Boton variante="secundario" tam="chico" onClick={() => usar(arma ? `Ataco con mi ${o.nombre.toLowerCase()} a ` : `Uso ${o.nombre}`)}>
                  Usar
                </Boton>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/* ---------- Conjuros ---------- */

function FichaConjuro({ c, lanzar, sinEspacios }: { c: Conjuro; lanzar?: (frase: string) => void; sinEspacios: boolean }) {
  const [abierto, setAbierto] = useState(false);
  const [Icono, familia]: [Icono, Familia] = c.mecanica.tipo === 'curacion' ? [HeartPulse, 'bosque'] : c.mecanica.dano ? [Zap, 'rubi'] : [Sparkles, 'violeta'];
  return (
    <li className={`carta fam-${familia} overflow-hidden`}>
      <div className="flex items-center gap-1 pr-2.5">
        <button type="button" onClick={() => setAbierto(!abierto)} aria-expanded={abierto} className="flex min-w-0 flex-1 items-center gap-3 p-2.5 text-left">
          <span className="insignia size-10 rounded-xl text-lg" aria-hidden>
            <Icono />
          </span>
          <span className="min-w-0 flex-1 leading-tight">
            <strong className="block">{c.nombre}</strong>
            <span className="text-[0.82rem] text-tinta-3">
              {c.zona === 'personal' ? 'sobre ti' : c.zona}
              {c.mecanica.dano && ` · ${c.mecanica.dano}`}
              {c.concentracion && (
                <span className="font-bold text-violeta-tinta">
                  {' '}
                  · <Brain className="inline size-3.5!" /> concentración
                </span>
              )}
            </span>
          </span>
        </button>
        {lanzar && (
          <Boton variante="secundario" tam="chico" disabled={sinEspacios} title={sinEspacios ? 'No te quedan espacios de ese nivel' : undefined} onClick={() => lanzar(`Lanzo ${c.nombre}`)}>
            Lanzar
          </Boton>
        )}
      </div>
      {abierto && (
        <div className="anim-aparecer space-y-1.5 border-t border-linea px-3 py-2.5 text-[0.95rem]">
          <p className="text-[0.82rem] font-bold text-tinta-3">
            {c.tiempo} · {c.alcance} · {c.duracion}
          </p>
          <p className="whitespace-pre-line text-tinta-2">{c.descripcion}</p>
          {c.nivelSuperior && <p className="text-tinta-2">A niveles superiores: {c.nivelSuperior}</p>}
        </div>
      )}
    </li>
  );
}

export function Conjuros({ p, lanzar }: { p?: Personaje; lanzar?: (frase: string) => void }) {
  if (!p) return <SinPersonaje />;
  const max = recursosMaximos(p);
  const lista = [...p.trucos, ...(p.clase === 'mago' ? p.preparados : p.conjuros)].flatMap((id) => conjuroPorId.get(id) ?? []);
  const niveles = [...new Set(lista.map((c) => c.nivel))].sort();
  const quedan = (r: string) => Math.max(0, (max[r] ?? 0) - recursoUsado(p, r));
  return (
    <div className="space-y-5">
      {Object.keys(max).length > 0 && (
        <ul className="grid gap-2 @container sm:grid-cols-2 lg:grid-cols-1">
          {Object.entries(max).map(([r, n]) => (
            <li key={r} className="carta flex items-center justify-between gap-3 px-3.5 py-2.5 font-bold">
              <span>{r.startsWith('espacio') ? <Termino id="espacio-conjuro">{NOMBRE_RECURSO[r]}</Termino> : NOMBRE_RECURSO[r]}</span>
              <Gemas quedan={quedan(r)} total={n} />
            </li>
          ))}
        </ul>
      )}
      {lista.length === 0 && Object.keys(max).length === 0 && <Vacio Icono={WandSparkles} titulo="Sin magia, por ahora">Tu personaje no lanza conjuros todavía. Lo suyo es otra cosa.</Vacio>}
      {niveles.map((n) => (
        <section key={n} className="space-y-2">
          <h3 className="titulo lanza text-[1.35rem] text-violeta-tinta">{n ? `Nivel ${n}` : <Termino id="truco">Trucos: sin límite</Termino>}</h3>
          <ul className="space-y-2">
            {lista
              .filter((c) => c.nivel === n)
              .map((c) => (
                <FichaConjuro key={c.id} c={c} lanzar={lanzar} sinEspacios={n > 0 && !Object.keys(max).some((r) => r.startsWith('espacio-') && Number(r.slice(8)) >= n && quedan(r) > 0)} />
              ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/* ---------- Diario ---------- */

const NOTAS: { tipo: 'mision' | 'pista' | 'personaje'; titulo: string; Icono: Icono; familia: Familia }[] = [
  { tipo: 'mision', titulo: 'Misiones', Icono: Target, familia: 'rubi' },
  { tipo: 'pista', titulo: 'Pistas', Icono: Search, familia: 'turquesa' },
  { tipo: 'personaje', titulo: 'Personajes', Icono: UserRound, familia: 'violeta' },
];

function Notas({ titulo, Icono, familia, xs }: { titulo: string; Icono: Icono; familia: Familia; xs: string[] }) {
  if (!xs.length) return null;
  return (
    <section className={`fam-${familia} space-y-2`}>
      <h3 className="flex items-center gap-2.5" style={{ color: 'var(--f-tinta)' }}>
        <span className="insignia" aria-hidden>
          <Icono />
        </span>
        <span className="titulo lanza flex-1 text-[1.35rem]">{titulo}</span>
      </h3>
      <ul className="space-y-1.5">
        {xs.map((t, i) => (
          <li key={i} className="aviso px-3 py-2 font-libro text-[1.05rem] leading-snug font-medium">
            {t}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Diario({ juego, resumen }: { juego: EstadoJuego; resumen?: string }) {
  // Las notas del DM sobre los PNJ son suyas; las reglas que decidió sí se muestran, para que todos sepan cómo se juega.
  const reglas = juego.memoria.filter((m) => m.tipo === 'regla').map((r) => r.texto);
  if (!juego.diario.length && !reglas.length && !resumen) return <Vacio Icono={BookOpenText} titulo="El diario está en blanco">El DM anotará aquí las pistas, misiones y personajes importantes.</Vacio>;
  return (
    <div className="space-y-5">
      {juego.escena.objetivo && (
        <p className="aviso fam-amb flex items-start gap-2 px-3 py-2.5 font-bold">
          <MapPin className="mt-0.5" /> {juego.escena.lugar}: {juego.escena.objetivo}
        </p>
      )}
      {NOTAS.map((n) => (
        <Notas key={n.tipo} titulo={n.titulo} Icono={n.Icono} familia={n.familia} xs={juego.diario.filter((d) => d.tipo === n.tipo).map((d) => d.texto)} />
      ))}
      <Notas titulo="Reglas de la mesa" Icono={Ruler} familia="piedra" xs={reglas} />
      {resumen && (
        <section className="fam-brasa space-y-2">
          <h3 className="flex items-center gap-2.5 text-brasa-tinta">
            <span className="insignia" aria-hidden>
              <BookMarked />
            </span>
            <span className="titulo lanza flex-1 text-[1.35rem]">La historia hasta ahora</span>
          </h3>
          <div className="pergamino narracion p-4 whitespace-pre-wrap">
            <Feather className="float-right ml-2 text-[#b78a35]" aria-hidden />
            {resumen}
          </div>
        </section>
      )}
    </div>
  );
}
