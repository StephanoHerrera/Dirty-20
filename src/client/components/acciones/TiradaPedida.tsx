import { useState, type CSSProperties } from 'react';
import { HandHelping, Info, Sparkles, TriangleAlert } from 'lucide-react';
import type { EstadoSala } from '../../../shared/types';
import type { TiradaPendiente } from '../../../shared/juego';
import { conSigno } from '../../../shared/personaje';
import { combinarModo, influencias, type Modo, type TipoTirada } from '../../../shared/condiciones';
import { nombreCorto } from '../../actores';
import { Boton } from '../../ui';
import { DadoEnEspera, DadoPlano } from '../Dados';

/** Modo con el que se tirará, igual que lo calcula el servidor (condiciones propias y del objetivo). */
export function modoPrevisto(estado: EstadoSala, t: TiradaPendiente, inspiracion: boolean) {
  const pj = estado.personajes.find((p) => p.id === t.personajeId)?.personaje;
  const objetivo = t.objetivo ? (estado.juego.monstruos.find((m) => m.id === t.objetivo)?.condiciones ?? []) : [];
  const inf = influencias(t.tipo as TipoTirada, pj?.estado?.condiciones ?? [], objetivo, t.caracteristica);
  if (inspiracion) inf.ventaja.push('✨ inspiración');
  if (t.ayuda) inf.ventaja.push(`🤝 ayuda de ${t.ayuda}`);
  return { ...combinarModo(t.modo as Modo, inf), fallaSola: inf.fallaSola };
}

/** Qué número hace falta en el dado y qué tan probable es, con ventaja o desventaja. */
export function posibilidades(t: Pick<TiradaPendiente, 'tipo' | 'bono' | 'cd'>, modo: Modo, ca?: number): { necesita: number; pct: number } | null {
  const meta = t.tipo === 'muerte' ? 10 : (t.cd ?? ca);
  if (meta === undefined) return null;
  const ataque = t.tipo === 'ataque' || t.tipo === 'ataque_conjuro';
  let necesita = meta - (t.tipo === 'muerte' ? 0 : t.bono);
  // En un ataque el 20 siempre pega y el 1 siempre falla.
  if (ataque) necesita = Math.min(20, Math.max(2, necesita));
  const p = Math.min(1, Math.max(0, (21 - necesita) / 20));
  const real = modo === 'ventaja' ? 1 - (1 - p) ** 2 : modo === 'desventaja' ? p ** 2 : p;
  return { necesita, pct: Math.round(real * 100) };
}

/** Lo que pidió el DM: el dado esperando, qué número hace falta, qué se arriesga y con qué ventaja. */
export function TiradaPedida({ t, estado, ocupado, tirar }: { t: TiradaPendiente; estado: EstadoSala; ocupado: boolean; tirar: (inspiracion: boolean) => void }) {
  const [usar, setUsar] = useState(false);
  const [lanzando, setLanzando] = useState(false);
  const inspirado = !!estado.personajes.find((p) => p.id === t.personajeId)?.personaje.estado?.inspirado;
  const { modo, razon, fallaSola } = modoPrevisto(estado, t, usar && inspirado);
  const objetivo = estado.juego.monstruos.find((m) => m.id === t.objetivo);
  const pos = fallaSola ? null : posibilidades(t, modo, objetivo?.ca);
  const lanzar = () => {
    if (ocupado || lanzando) return;
    setLanzando(true);
    tirar(usar && inspirado);
    setTimeout(() => setLanzando(false), 1500);
  };
  return (
    // Con el celular acostado van lado a lado qué necesitas y el botón: así se puede tirar sin deslizar.
    <section className="anim-subir relative overflow-hidden rounded-3xl border-2 border-violeta bg-violeta-claro p-3 text-violeta-tinta acostado:grid acostado:grid-cols-[1.2fr_1fr] acostado:items-center acostado:gap-x-5 acostado:py-2" aria-label="Te toca tirar">
      <div>
        <div className="flex items-center gap-3">
          <button type="button" onClick={lanzar} disabled={ocupado} className="anim-flotar flex-none rounded-full active:scale-90" tabIndex={-1} aria-hidden>
            <DadoEnEspera girando={lanzando} tam={84} />
          </button>
          <div className="min-w-0 flex-1">
            <p className="titulo text-2xl leading-none font-bold">
              {t.tipo === 'muerte' ? 'Entre la vida y la muerte' : t.etiqueta.replace(/^Tira /, '')}
              {objetivo && <span className="text-rubi-tinta"> → {nombreCorto(objetivo.nombre)}</span>}
            </p>
            {pos && (
              <div className="mt-1.5">
                <p className="text-[0.95rem] leading-tight font-bold">
                  {pos.necesita <= 1 ? 'Lo logras saques lo que saques' : pos.necesita > 20 ? 'Ni con un 20 alcanza' : <>Necesitas <strong className="text-lg font-extrabold">{pos.necesita} o más</strong> en el dado</>}
                </p>
                <div className="mt-1 flex items-center gap-2 text-xs font-extrabold" title="Qué tan probable es que lo logres">
                  <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-white">
                    <span className="block h-full origin-left rounded-full bg-violeta transition-transform duration-500" style={{ transform: `scaleX(${pos.pct / 100})` } as CSSProperties} />
                  </span>
                  {pos.pct} %
                </div>
              </div>
            )}
            <p className="mt-1 text-xs font-bold opacity-80">
              {t.cd !== undefined && `CD ${t.cd} · `}
              {objetivo && `CA ${objetivo.ca} · `}
              tu bono {conSigno(t.bono)}
            </p>
          </div>
        </div>
        <div className="mt-2.5 space-y-2 text-[0.92rem] font-bold empty:hidden acostado:mt-1.5 acostado:space-y-1 acostado:leading-tight">
          {t.riesgo && (
            <p className="flex items-start gap-2 text-brasa-tinta">
              <TriangleAlert className="mt-0.5 text-brasa" /> Si fallas: {t.riesgo}
            </p>
          )}
          {razon && (
            <p className="flex items-start gap-2 text-cielo-tinta">
              <Info className="mt-0.5 text-cielo" /> {razon}
            </p>
          )}
          {fallaSola && <p className="text-rubi">Fallas sin tirar: estás {fallaSola}</p>}
        </div>
      </div>
      <div className="mt-3 space-y-3 acostado:mt-0 acostado:space-y-2 acostado:pb-1">
        {inspirado && (
          <button type="button" role="switch" aria-checked={usar} onClick={() => setUsar(!usar)} className="flex w-full items-center gap-2.5 rounded-xl bg-oro-claro px-3 py-2 text-left text-[0.92rem] leading-tight font-bold text-oro-tinta">
            <Sparkles />
            <span className="flex-1">Gastar mi inspiración para tirar con ventaja</span>
            <span className="interruptor" aria-hidden />
          </button>
        )}
        <Boton tam="grande" className={`w-full ${lanzando ? '' : 'destello'}`} disabled={ocupado || lanzando} onClick={lanzar}>
          {t.etiqueta} ({conSigno(t.bono)}){modo !== 'normal' ? ` con ${modo}` : ''}
        </Boton>
      </div>
    </section>
  );
}

/** Alguien más tiene que tirar: qué, qué arriesga, y el botón para echarle la mano. */
export function TiradaAjena({ t, estado, puedoAyudar, ocupado, ayudar }: { t: TiradaPendiente; estado: EstadoSala; puedoAyudar: boolean; ocupado: boolean; ayudar: () => void }) {
  const color = estado.jugadores.find((j) => j.id === t.jugadorId)?.color ?? '#8a7fa0';
  return (
    <div className="aviso fam-violeta flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2 text-[0.92rem]" style={{ ['--jugador' as string]: color } as CSSProperties}>
      <DadoPlano caras={20} valor="?" tam={34} />
      <p className="min-w-0 flex-1 basis-44 leading-tight font-bold">
        Esperando a <span className="tinta-jugador">{nombreCorto(t.nombre)}</span>: {t.etiqueta.replace('Tira ', '')}
        {t.cd ? `, CD ${t.cd}` : ''}
        {t.riesgo && <span className="block text-[0.82rem] text-brasa-tinta">Si falla: {t.riesgo}</span>}
        {t.ayuda && <span className="block text-[0.82rem] text-bosque-tinta">Le ayuda {t.ayuda}</span>}
      </p>
      {puedoAyudar && !t.ayuda && t.tipo !== 'muerte' && !t.concentracion && (
        <Boton variante="familia" tam="chico" className="fam-bosque" disabled={ocupado} onClick={ayudar} title="Le das ventaja en esta tirada. Gastas tu acción de este turno.">
          <HandHelping /> Ayudar (usa tu acción)
        </Boton>
      )}
    </div>
  );
}
