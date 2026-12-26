import { useEffect, useState } from 'react';
import { ArrowLeft, Backpack, Check, ChevronLeft, ChevronRight, Dumbbell, Feather, GraduationCap, PawPrint, Save, ScrollText, Shield, Sparkles, Swords } from 'lucide-react';
import { clasePorId, razaPorId, trasfondoPorId } from '../../../shared/contenido';
import {
  Personaje,
  costoCompra,
  conjurosAElegir,
  habilidadesAElegir,
  habilidadesFijas,
  idiomasAElegir,
  calcular,
  trucosDeRaza,
  validarPersonaje,
  PUNTOS_COMPRA,
  type Personaje as TPersonaje,
} from '../../../shared/personaje';
import type { TiradaCaracteristica } from '../../../shared/types';
import { api, navegar } from '../../api';
import { AvisoError, Boton, Cargando, Ventana } from '../../ui';
import type { Icono } from '../../iconos';
import { Hoja } from '../../components/Hoja';
import { equipoRecomendado, personajeSorpresa } from '../../generadores';
import { guardarPersonaje, personajeGuardado } from '../../biblioteca';
import { PasoCaracteristicas, PasoClase, PasoRaza } from './Pasos1a3';
import { PasoEquipo, PasoIdentidad, PasoResumen, PasoTrasfondo } from './Pasos4a7';
import type { Cambiar } from './comun';

const PASOS: { nombre: string; corto: string; Icono: Icono }[] = [
  { nombre: 'Elige tu raza', corto: 'Raza', Icono: PawPrint },
  { nombre: 'Elige tu clase', corto: 'Clase', Icono: Shield },
  { nombre: 'Tus características', corto: 'Características', Icono: Dumbbell },
  { nombre: 'Trasfondo y habilidades', corto: 'Trasfondo', Icono: GraduationCap },
  { nombre: 'Equipo y conjuros', corto: 'Equipo', Icono: Backpack },
  { nombre: 'Quién es', corto: 'Identidad', Icono: Feather },
  { nombre: 'Así quedó', corto: 'Resumen', Icono: ScrollText },
];

const VACIO: TPersonaje = {
  version: 1,
  nombre: '',
  raza: '',
  clase: '',
  nivel: 1,
  xp: 0,
  trasfondo: '',
  metodo: 'estandar',
  base: { fue: 15, des: 14, con: 13, int: 12, sab: 10, car: 8 },
  bonosElegidos: [],
  mejoras: [],
  habilidades: [],
  pericias: [],
  idiomas: [],
  trucos: [],
  conjuros: [],
  preparados: [],
  equipo: [],
  oro: 0,
  identidad: { personalidad: '', ideal: '', vinculo: '', defecto: '', historia: '' },
};

/** ¿Qué falta en cada paso? Vacío = listo. */
function pendientes(p: TPersonaje, paso: number): string[] {
  const raza = razaPorId.get(p.raza);
  const clase = clasePorId.get(p.clase);
  const f: string[] = [];
  if (paso === 0) {
    if (!raza) f.push('Elige una raza');
    if (raza?.subrazas?.length && !p.subraza) f.push('Elige una subraza');
    if (raza?.linajes && !p.linaje) f.push('Elige tu linaje dracónico');
    if (raza?.bonosElegibles && p.bonosElegidos.length < raza.bonosElegibles.cantidad) f.push('Elige dos características para +1');
  }
  if (paso === 1) {
    if (!clase) f.push('Elige una clase');
    if (p.clase === 'hechicero' && !p.ancestro) f.push('Elige tu ancestro dragón');
  }
  if (paso === 2 && p.metodo === 'compra') {
    const c = costoCompra(p.base);
    if (c === null || c > PUNTOS_COMPRA) f.push('Ajusta la compra de puntos');
  }
  if (paso === 3) {
    if (!trasfondoPorId.get(p.trasfondo)) f.push('Elige un trasfondo');
    const fijas = habilidadesFijas(p);
    if (p.habilidades.filter((h) => !fijas.includes(h)).length < habilidadesAElegir(p)) f.push('Te faltan habilidades por elegir');
    if (p.pericias.length < (clase?.pericia ?? 0)) f.push('Te faltan pericias por elegir');
    if (p.clase === 'guerrero' && !p.estiloCombate) f.push('Elige un estilo de combate');
    if (p.idiomas.filter((i) => i.trim()).length < idiomasAElegir(p)) f.push('Te faltan idiomas');
  }
  if (paso === 4) {
    const m = calcular(p).magia;
    const { fijos, elegibleDe } = trucosDeRaza(p);
    const propios = p.trucos.filter((t) => !fijos.includes(t)).length;
    if (propios < (m?.trucos ?? 0) + (elegibleDe ? 1 : 0)) f.push('Te faltan trucos');
    if (m && p.conjuros.filter((s) => !m.siempre.includes(s)).length < conjurosAElegir(p)) f.push('Te faltan conjuros');
    if (p.clase === 'mago' && m && p.preparados.length < Math.min(m.preparables ?? 0, p.conjuros.length)) f.push('Prepara tus conjuros');
  }
  if (paso === 5 && !p.nombre.trim()) f.push('Ponle nombre');
  if (paso === 6) f.push(...validarPersonaje(p));
  return f;
}

/**
 * Asistente paso a paso. Con `campanaId` crea o edita tu personaje de esa mesa; sin él, trabaja
 * sobre «Mis personajes» (`bibliotecaId`: «nuevo» o el id de uno guardado).
 */
export function Asistente({ campanaId, bibliotecaId = 'nuevo' }: { campanaId?: string; bibliotecaId?: string }) {
  const volver = campanaId ? `/c/${campanaId}` : '/personajes';
  const [p, setP] = useState<TPersonaje | null>(null);
  const [paso, setPaso] = useState(0);
  const [alcanzado, setAlcanzado] = useState(0);
  const [editando, setEditando] = useState(false);
  const [tiradas, setTiradas] = useState<TiradaCaracteristica[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [verHoja, setVerHoja] = useState(false);

  useEffect(() => {
    const importado = (history.state as { importado?: unknown } | null)?.importado;
    const cargar = (inicial: TPersonaje, existente: boolean) => {
      setP(inicial);
      setEditando(existente);
      if (existente || importado) {
        setAlcanzado(6);
        setPaso(6);
      }
      if (inicial.metodo === 'tirada') setTiradas(Object.values(inicial.base).map((total) => ({ dados: [], descartado: 0, total })));
    };
    if (importado) {
      const r = Personaje.safeParse(importado);
      if (r.success) return cargar({ ...r.data, estado: undefined }, false);
      setError('El archivo no es un personaje válido');
    }
    if (!campanaId) {
      const guardado = bibliotecaId !== 'nuevo' ? personajeGuardado(bibliotecaId) : undefined;
      if (bibliotecaId !== 'nuevo' && !guardado) return setError('Ese personaje ya no está guardado en este dispositivo');
      return cargar(guardado?.personaje ?? VACIO, !!guardado);
    }
    api<{ personaje: TPersonaje | null }>(`/api/campanas/${campanaId}/personaje`)
      .then((r) => cargar(r.personaje ?? VACIO, !!r.personaje))
      .catch((e) => setError(e.message));
  }, [campanaId, bibliotecaId]);

  if (!p)
    return (
      <main className="mx-auto max-w-lg p-6">
        {error ? <AvisoError texto={error} /> : <Cargando />}
        {error && (
          <Boton variante="secundario" className="mt-4" onClick={() => navegar(volver)}>
            <ArrowLeft /> Volver
          </Boton>
        )}
      </main>
    );

  const cambiar: Cambiar = (c) => setP((x) => (x ? { ...x, ...(typeof c === 'function' ? c(x) : c) } : x));
  const falta = pendientes(p, paso);

  function ir(n: number) {
    // Al llegar al equipo por primera vez, se carga el paquete recomendado.
    if (n === 4 && p!.equipo.length === 0) cambiar({ equipo: equipoRecomendado(p!.clase, p!.trasfondo), oro: trasfondoPorId.get(p!.trasfondo)?.oro ?? 0 });
    setPaso(n);
    setAlcanzado((a) => Math.max(a, n));
    window.scrollTo({ top: 0 });
  }

  async function terminar() {
    setGuardando(true);
    setError(null);
    try {
      if (campanaId) await api(`/api/campanas/${campanaId}/personaje`, { personaje: p }, 'PUT');
      else guardarPersonaje(p!, bibliotecaId === 'nuevo' ? undefined : bibliotecaId);
      navegar(volver);
    } catch (e) {
      setError((e as Error).message);
      setGuardando(false);
    }
  }

  const Paso = PASOS[paso];
  return (
    <div className="flex min-h-full flex-col">
      <header className="barra-mesa sticky top-0 z-30 shadow-[0_6px_18px_-10px_rgb(44_37_54/0.7)]">
        <div className="mx-auto flex max-w-7xl items-center gap-2 px-3 py-2 sm:px-4">
          <button type="button" onClick={() => navegar(volver)} className="redondo hover:bg-white/20" aria-label={campanaId ? 'Volver a la mesa' : 'Mis personajes'} title={campanaId ? 'Volver a la mesa' : 'Mis personajes'}>
            <ArrowLeft />
          </button>
          <h1 className="titulo min-w-0 flex-1 truncate text-[1.6rem]">
            {editando ? 'Editar' : 'Crea'}
            <span className="hidden sm:inline"> {editando ? 'personaje' : 'tu personaje'}</span>
            <span className="sm:hidden"> tu héroe</span>
          </h1>
          <Boton
            tam="chico"
            onClick={() => {
              setP(personajeSorpresa());
              setTiradas(null);
              setAlcanzado(6);
              setPaso(6);
            }}
          >
            <Sparkles /> Sorpréndeme
          </Boton>
        </div>
        <nav aria-label="Pasos" className="mx-auto max-w-7xl px-2 pb-2 sm:px-3">
          <ol className="flex">
            {PASOS.map((x, i) => (
              <li key={x.nombre} className="flex min-w-0 flex-1 items-center">
                <button
                  type="button"
                  onClick={() => ir(i)}
                  disabled={i > alcanzado}
                  aria-current={paso === i ? 'step' : undefined}
                  aria-label={`Paso ${i + 1}: ${x.nombre}`}
                  className={`flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-xl px-0.5 py-1 text-xs font-bold transition-opacity ${i > alcanzado ? 'opacity-50' : 'hover:bg-white/15'}`}
                >
                  <span className={`flex size-8 items-center justify-center rounded-full transition-colors ${paso === i ? 'bg-oro text-oro-tinta' : i < alcanzado ? 'bg-white text-amb-tinta' : 'bg-white/25'}`}>
                    {i < alcanzado && i !== paso ? <Check className="stroke-[3.5]" /> : <x.Icono />}
                  </span>
                  <span className={`hidden max-w-full truncate md:block ${paso === i ? 'text-[#ffd873]' : ''}`}>{x.corto}</span>
                </button>
              </li>
            ))}
          </ol>
        </nav>
      </header>

      <div className="mx-auto grid w-full max-w-7xl flex-1 gap-6 px-4 pt-5 lg:grid-cols-[1fr_390px] lg:pb-5">
        <main className="flex min-w-0 flex-col">
          <div key={paso} className="anim-subir flex-1 space-y-5 pb-6">
            <h2 className="titulo text-[2.1rem] text-amb-tinta">{Paso.nombre}</h2>
            {paso === 0 && <PasoRaza p={p} cambiar={cambiar} />}
            {paso === 1 && <PasoClase p={p} cambiar={cambiar} />}
            {paso === 2 && <PasoCaracteristicas p={p} cambiar={cambiar} tiradas={tiradas} setTiradas={setTiradas} />}
            {paso === 3 && <PasoTrasfondo p={p} cambiar={cambiar} />}
            {paso === 4 && <PasoEquipo p={p} cambiar={cambiar} />}
            {paso === 5 && <PasoIdentidad p={p} cambiar={cambiar} campanaId={campanaId} />}
            {paso === 6 && <PasoResumen p={p} />}
            <AvisoError texto={error} />
          </div>
          <div className="sticky bottom-0 z-20 -mx-4 flex items-center gap-2.5 border-t-2 border-linea bg-white px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:mx-0 lg:rounded-t-2xl lg:border-x-2">
            <Boton variante="secundario" disabled={paso === 0} onClick={() => ir(paso - 1)}>
              <ChevronLeft /> <span className="sr-only sm:not-sr-only">Anterior</span>
            </Boton>
            <Boton variante="fantasma" className="flex-col gap-0.5 px-2.5 text-xs sm:flex-row sm:gap-2 sm:text-base lg:hidden" onClick={() => setVerHoja(true)}>
              <ScrollText /> <span>Ver hoja</span>
            </Boton>
            <span className="min-w-0 flex-1 text-right text-[0.92rem] leading-tight font-bold text-brasa-tinta">{paso < 6 && falta[0]}</span>
            {paso < 6 ? (
              <Boton disabled={falta.length > 0} onClick={() => ir(paso + 1)}>
                Siguiente <ChevronRight />
              </Boton>
            ) : (
              <Boton className={falta.length ? '' : 'destello'} disabled={falta.length > 0 || guardando} onClick={terminar}>
                {campanaId && !editando ? <Swords /> : <Save />} {editando ? 'Guardar cambios' : campanaId ? 'Listo para la aventura' : 'Guardar personaje'}
              </Boton>
            )}
          </div>
        </main>

        <aside className="hidden lg:block" aria-label="Hoja en vivo">
          <div className="carta sticky top-32 max-h-[calc(100dvh-9.5rem)] overflow-y-auto p-4">
            <Hoja p={p} compacta />
          </div>
        </aside>
      </div>
      {verHoja && (
        <Ventana titulo="Tu hoja" Icono={ScrollText} familia="cielo" cerrar={() => setVerHoja(false)}>
          <Hoja p={p} compacta />
        </Ventana>
      )}
    </div>
  );
}
