import { useEffect, useState } from 'react';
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
import { AvisoError, Boton } from '../../ui';
import { Hoja } from '../../components/Hoja';
import { equipoRecomendado, personajeSorpresa } from '../../generadores';
import { guardarPersonaje, personajeGuardado } from '../../biblioteca';
import { PasoCaracteristicas, PasoClase, PasoRaza } from './Pasos1a3';
import { PasoEquipo, PasoIdentidad, PasoResumen, PasoTrasfondo } from './Pasos4a7';
import type { Cambiar } from './comun';

const PASOS = ['Raza', 'Clase', 'Características', 'Trasfondo y habilidades', 'Equipo y conjuros', 'Identidad', 'Resumen'];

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

  if (!p) return <main className="p-6 text-stone-400">{error ?? 'Cargando…'}</main>;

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

  return (
    <div className="mx-auto max-w-7xl px-4 py-4">
      <header className="mb-4 flex flex-wrap items-center gap-3">
        <button onClick={() => navegar(volver)} className="text-stone-300 hover:text-stone-100">
          ← {campanaId ? 'Volver a la mesa' : 'Mis personajes'}
        </button>
        <h1 className="flex-1 font-serif text-2xl text-amber-300">{editando ? 'Editar personaje' : 'Crea tu personaje'}</h1>
        <Boton
          variante="secundario"
          onClick={() => {
            setP(personajeSorpresa());
            setTiradas(null);
            setAlcanzado(6);
            setPaso(6);
          }}
        >
          🎁 Sorpréndeme
        </Boton>
      </header>

      <nav aria-label="Pasos" className="mb-4 overflow-x-auto">
        <ol className="flex min-w-max gap-1">
          {PASOS.map((nombre, i) => (
            <li key={nombre}>
              <button
                type="button"
                onClick={() => ir(i)}
                disabled={i > alcanzado}
                aria-current={paso === i ? 'step' : undefined}
                className={`rounded-full px-3 py-1 text-sm ${
                  paso === i ? 'bg-amber-400 font-semibold text-stone-950' : i <= alcanzado ? 'bg-stone-800 text-stone-200 hover:bg-stone-700' : 'bg-stone-900 text-stone-400'
                }`}
              >
                {i + 1}. {nombre}
              </button>
            </li>
          ))}
        </ol>
      </nav>

      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <main className="min-w-0 space-y-6">
          <h2 className="font-serif text-3xl">{PASOS[paso]}</h2>
          {paso === 0 && <PasoRaza p={p} cambiar={cambiar} />}
          {paso === 1 && <PasoClase p={p} cambiar={cambiar} />}
          {paso === 2 && <PasoCaracteristicas p={p} cambiar={cambiar} tiradas={tiradas} setTiradas={setTiradas} />}
          {paso === 3 && <PasoTrasfondo p={p} cambiar={cambiar} />}
          {paso === 4 && <PasoEquipo p={p} cambiar={cambiar} />}
          {paso === 5 && <PasoIdentidad p={p} cambiar={cambiar} campanaId={campanaId} />}
          {paso === 6 && <PasoResumen p={p} />}

          <AvisoError texto={error} />
          <div className="sticky bottom-0 flex flex-wrap items-center gap-3 border-t border-stone-800 bg-stone-950/95 py-3">
            <Boton variante="secundario" disabled={paso === 0} onClick={() => ir(paso - 1)}>
              ← Anterior
            </Boton>
            {paso < 6 ? (
              <Boton disabled={falta.length > 0} onClick={() => ir(paso + 1)}>
                Siguiente →
              </Boton>
            ) : (
              <Boton disabled={falta.length > 0 || guardando} onClick={terminar}>
                {editando ? 'Guardar cambios' : campanaId ? '⚔️ Listo para la aventura' : '💾 Guardar en Mis personajes'}
              </Boton>
            )}
            {paso < 6 && falta.length > 0 && <span className="text-sm text-amber-200">{falta[0]}</span>}
            <Boton variante="fantasma" className="ml-auto lg:hidden" onClick={() => setVerHoja(!verHoja)} aria-expanded={verHoja}>
              {verHoja ? 'Ocultar hoja' : 'Ver hoja'}
            </Boton>
          </div>
        </main>

        <aside className={`${verHoja ? 'block' : 'hidden'} lg:block`} aria-label="Hoja en vivo">
          <div className="rounded-2xl border border-stone-700 bg-stone-900/70 p-4 lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto">
            <Hoja p={p} compacta />
          </div>
        </aside>
      </div>
    </div>
  );
}
