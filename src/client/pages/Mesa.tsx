import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Backpack, BookMarked, BookOpenText, CircleQuestionMark, Crown, House, Images, Speech, Star, Swords, UserPlus, UserRound, Volume2, VolumeX, WandSparkles, WifiOff, X } from 'lucide-react';
import { api, local, navegar, recordarCampana, urlImagen } from '../api';
import { puedeSubir } from '../../shared/personaje';
import { actoresDe, type Actor } from '../actores';
import { ambienteDe, pintarAmbiente } from '../ambiente';
import { misPersonajes } from '../biblioteca';
import { Anfitrion } from '../components/Anfitrion';
import { Glosario, Tutorial } from '../components/Ayuda';
import { BarraAcciones, type Borrador } from '../components/BarraAcciones';
import { Biblioteca } from '../components/Biblioteca';
import { Chat } from '../components/Chat';
import { ElegirEnLaMesa } from '../components/ElegirHeroe';
import { EscenarioColumna, EscenarioFranja } from '../components/Escenario';
import { AnuncioCombate, DadoAnimado, InvitarConQR, SalaEspera, TituloCapitulo, type TiradaEnPantalla } from '../components/Espectaculo';
import { MiPersonaje } from '../components/MiPersonaje';
import { Conjuros, Diario, Inventario } from '../components/Paneles';
import { Pantalla } from '../components/Portada';
import { conjurosListos, talentosDe } from '../components/acciones/PanelesAccion';
import { avisarTurno, voz } from '../efectos';
import { IconoD20, type Familia, type Icono } from '../iconos';
import { useMedio, useTeclado } from '../pantalla';
import { sonido } from '../sonido';
import { AvisoError, Boton, Cargando, Interruptor, Tarjeta, Ventana } from '../ui';
import { useSala } from '../useSala';
import { NOMBRE_TONO } from '../../shared/juego';
import type { Mensaje } from '../../shared/types';
import { FormEntrar } from './FormEntrar';

interface InfoCampana {
  id: string;
  nombre: string;
  jugadores: string[];
  yo: string | null;
}

export function Mesa({ campanaId }: { campanaId: string }) {
  const [info, setInfo] = useState<InfoCampana | null>(null);
  const [error, setError] = useState<string | null>(null);

  const cargar = () =>
    api<InfoCampana>(`/api/campanas/${campanaId}`)
      .then((c) => {
        setInfo(c);
        recordarCampana({ id: c.id, nombre: c.nombre });
      })
      .catch((e) => setError(e.message));

  useEffect(() => {
    cargar();
  }, [campanaId]);

  if (error) return <Fallo texto={error} />;
  if (!info)
    return (
      <Pantalla>
        <Cargando />
      </Pantalla>
    );
  if (!info.yo) {
    return (
      <Pantalla lugar="La taberna">
        <Tarjeta titulo={info.nombre}>
          <FormEntrar campanaId={campanaId} texto="Entra con tu nombre y PIN." alEntrar={cargar} />
        </Tarjeta>
      </Pantalla>
    );
  }
  return <Sala campanaId={campanaId} />;
}

const Fallo = ({ texto }: { texto: string }) => (
  <Pantalla>
    <AvisoError texto={texto} />
    <Boton variante="secundario" onClick={() => navegar('/')}>
      Volver al inicio
    </Boton>
  </Pantalla>
);

/* ---------- Secciones personales ---------- */

type Seccion = 'hoja' | 'mochila' | 'magia' | 'diario' | 'imagenes';
/** Cada sección con su color, para saber dónde estás de un vistazo. */
const SECCIONES: Record<Seccion, { nombre: string; Icono: Icono; familia: Familia }> = {
  hoja: { nombre: 'Hoja', Icono: UserRound, familia: 'cielo' },
  mochila: { nombre: 'Mochila', Icono: Backpack, familia: 'brasa' },
  magia: { nombre: 'Magia', Icono: WandSparkles, familia: 'violeta' },
  diario: { nombre: 'Diario', Icono: BookOpenText, familia: 'turquesa' },
  imagenes: { nombre: 'Imágenes', Icono: Images, familia: 'rosa' },
};

function Sala({ campanaId }: { campanaId: string }) {
  const yoRef = useRef<string | null>(null);
  const [dado, setDado] = useState<TiradaEnPantalla | null>(null);
  // Mientras el dado rueda, el chat no adelanta el resultado: guarda ese mensaje y los que sigan hasta que cae.
  const [rodando, setRodando] = useState<number | null>(null);
  const [capitulo, setCapitulo] = useState<{ lugar: string; objetivo: string } | null>(null);
  const [combateNuevo, setCombateNuevo] = useState(false);
  const [vozAuto, setVozAuto] = useState(voz.automatica());
  const alMensaje = (m: Mensaje) => {
    if (m.tipo === 'tirada' && m.tirada) {
      sonido.dados(m.tirada.natural20 ? 'veinte' : m.tirada.natural1 ? 'uno' : 'normal');
      // El dado rueda en pantalla para tus tiradas, y para un 20 o un 1 de cualquiera.
      if (m.autorId === yoRef.current || m.tirada.natural20 || m.tirada.natural1) {
        setDado({ clave: m.id, autor: m.autor, tirada: m.tirada, ataque: / vs CA /.test(m.texto) });
        setRodando((r) => r ?? m.id);
      }
    }
    if (m.tipo === 'narracion' && voz.automatica()) voz.leer(m.texto);
  };
  const sala = useSala(campanaId, alMensaje);
  const { estado, conectado, error, parcial } = sala;
  yoRef.current = estado?.yo ?? null;
  const mensajes = useMemo(() => (rodando === null ? estado?.mensajes : estado?.mensajes.filter((m) => m.id < rodando)) ?? [], [estado?.mensajes, rodando]);

  // ¿Le toca a este jugador? (tirada pedida, su turno en combate, o el DM solo lo espera a él o a ella)
  const j = estado?.juego;
  const yo = useMemo(() => (estado ? actoresDe(estado).grupo.find((a) => a.soyYo) : undefined), [estado]);
  const tiradaMia = !!j?.tiradasPendientes.some((t) => t.jugadorId === estado?.yo);
  const meToca = !!yo && !estado?.pausada && (yo.espera || (yo.enTurno && !yo.actuo && yo.pv > 0));
  const tocabaAntes = useRef(false);
  useEffect(() => {
    if (meToca && !tocabaAntes.current) avisarTurno();
    tocabaAntes.current = meToca;
  }, [meToca]);

  // Título de capítulo cuando el DM cambia de lugar (no al cargar la página).
  const lugar = j?.escena.lugar;
  const lugarAntes = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (lugar && lugarAntes.current !== undefined && lugar !== lugarAntes.current && lugar !== 'Por comenzar') setCapitulo({ lugar, objetivo: j?.escena.objetivo ?? '' });
    lugarAntes.current = lugar;
  }, [lugar]);

  // Espadas en pantalla al empezar un combate.
  const hayCombate = j ? !!j.combate : undefined;
  const combateAntes = useRef<boolean | undefined>(undefined);
  useEffect(() => {
    if (hayCombate && combateAntes.current === false) setCombateNuevo(true);
    if (hayCombate !== undefined) combateAntes.current = hayCombate;
  }, [hayCombate]);

  // El lugar tiñe toda la mesa.
  const ambiente = useMemo(() => (j ? ambienteDe(j) : null), [j?.escena.lugar, j?.escena.objetivo, hayCombate]);
  useEffect(() => {
    if (ambiente) pintarAmbiente(ambiente.paleta);
  }, [ambiente]);
  useEffect(() => () => pintarAmbiente(null), []);

  const [conSonido, setConSonido] = useState(sonido.activo());
  const compu = useMedio('(min-width: 900px)');
  const ancha = useMedio('(min-width: 1240px)');
  const bajita = useMedio('(max-height: 520px)');
  const teclado = useTeclado();
  // Celular: qué sección se ve. Computadora: qué pestaña de la carpeta está abierta (o ninguna).
  const [seccion, setSeccion] = useState<Seccion | null>(null);
  const [pestana, setPestana] = useState<Seccion | null>(() => local.leer<Seccion | null>('pestana-mesa', innerWidth >= 1240 ? 'hoja' : null));
  const abrirPestana = (id: Seccion | null) => {
    setPestana(id);
    local.guardar('pestana-mesa', id);
  };
  const [menu, setMenu] = useState<'menu' | 'anfitrion' | 'invitar' | null>(null);
  // Al entrar sin personaje, si tienes alguno en «Mis personajes», se pregunta con cuál juegas.
  const [preguntarHeroe, setPreguntarHeroe] = useState(() => misPersonajes().length > 0);
  const [ayuda, setAyuda] = useState<'tutorial' | 'glosario' | null>(() => (local.leer('tutorial-visto', false) ? null : 'tutorial'));
  const [plegada, setPlegada] = useState(() => local.leer('escena-plegada', false));
  const plegar = () => {
    local.guardar('escena-plegada', !plegada);
    setPlegada(!plegada);
  };
  // Escenario grande: se cierra la carpeta para que quepan el mapa y la historia; al reducirlo, vuelve.
  const [amplio, setAmplio] = useState(false);
  const pestanaAntes = useRef<Seccion | null>(null);
  const ampliar = () => {
    if (!amplio) pestanaAntes.current = pestana;
    setPestana(amplio ? pestanaAntes.current : null);
    setAmplio(!amplio);
  };
  const [borrador, setBorrador] = useState<Borrador | null>(null);
  const preparar = useCallback((b: Omit<Borrador, 'clave'>) => {
    setBorrador({ ...b, clave: Date.now() });
    setSeccion(null);
  }, []);
  const tocarEnemigo = useCallback((a: Actor) => preparar({ atacar: a.id }), [preparar]);
  const [resumen, setResumen] = useState<'aviso' | 'abierto' | 'visto'>(() => {
    try {
      return sessionStorage.getItem(`resumen-${campanaId}`) === 'visto' ? 'visto' : 'aviso';
    } catch {
      return 'aviso';
    }
  });
  const verResumen = (v: 'abierto' | 'visto') => {
    setResumen(v);
    try {
      sessionStorage.setItem(`resumen-${campanaId}`, 'visto');
    } catch {
      /* sin almacenamiento */
    }
  };
  // Solo se animan los mensajes que llegan después de cargar (no el historial).
  const nuevosDesde = useRef<number | null>(null);
  if (estado && nuevosDesde.current === null) nuevosDesde.current = estado.mensajes.at(-1)?.id ?? 0;

  // Si el DM te pide tirar, la mesa vuelve a la aventura.
  useEffect(() => {
    if (tiradaMia) setSeccion(null);
  }, [tiradaMia]);

  const leer = useMemo(() => (voz.disponible() ? (texto: string) => voz.leer(texto) : undefined), []);

  if (error) return <Fallo texto={error} />;
  if (!estado || !ambiente)
    return (
      <Pantalla>
        <Cargando texto="Entrando a la mesa…" />
      </Pantalla>
    );

  const esAnfitrion = estado.campana.anfitrionId === estado.yo;
  const personaje = estado.personajes.find((x) => x.jugadorId === estado.yo)?.personaje;
  const subeNivel = !!personaje && puedeSubir(personaje);
  const miColor = estado.jugadores.find((x) => x.id === estado.yo)?.color;
  // Con URL_PUBLICA el enlace sirve aunque el anfitrión abra la mesa como localhost.
  const enlace = estado.campana.invitacion ? `${estado.campana.urlPublica ?? location.origin}/unirse/${estado.campana.invitacion}` : null;
  // Fondo fijo del lugar: se ve tenue detrás de la historia.
  const fondo = estado.imagenes.find((i) => i.id === estado.juego.escena.fondoId && i.tipo !== 'mapa');
  const conMagia = !!personaje && (conjurosListos(personaje).length > 0 || talentosDe(personaje).length > 0);

  const alternarSonido = () => {
    sonido.alternar();
    setConSonido(sonido.activo());
  };
  const alternarVoz = () => {
    voz.alternarAutomatica();
    setVozAuto(voz.automatica());
  };

  const contenido = (s: Seccion): ReactNode => {
    if (s === 'hoja')
      return <MiPersonaje campanaId={campanaId} personaje={personaje} color={miColor} tirar={(etiqueta, modificador, dados) => void sala.tirar({ caras: (dados?.caras ?? 20) as 20, cantidad: dados?.cantidad ?? 1, modificador, modo: 'normal', etiqueta })} />;
    const usar = estado.juego.iniciada ? (texto: string) => preparar({ texto }) : undefined;
    if (s === 'mochila') return <Inventario p={personaje} usar={usar} />;
    if (s === 'magia') return <Conjuros p={personaje} lanzar={usar} />;
    if (s === 'diario') return <Diario juego={estado.juego} resumen={estado.campana.resumen} />;
    return <Biblioteca campanaId={campanaId} imagenes={estado.imagenes} yo={estado.yo} esAnfitrion={esAnfitrion} escenaId={estado.juego.escena.imagenId} fondoId={estado.juego.escena.fondoId} />;
  };

  const historia = (
    <>
      <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
        {fondo && <div aria-hidden className="pointer-events-none absolute inset-0 bg-cover bg-center opacity-25" style={{ backgroundImage: `url(${urlImagen(fondo.id)})` }} />}
        {estado.campana.resumen && resumen === 'aviso' && estado.juego.iniciada && !teclado && (
          <div className="aviso fam-oro anim-bajar relative z-10 mx-3 mt-3 flex items-center gap-2 py-1.5 pr-1.5 pl-3 sm:mx-auto sm:w-full sm:max-w-[44rem]">
            <BookMarked className="flex-none" />
            <p className="min-w-0 flex-1 truncate font-bold">Anteriormente en su aventura…</p>
            <Boton tam="chico" onClick={() => verResumen('abierto')}>
              Leer
            </Boton>
            <button type="button" className="redondo size-9 hover:bg-white/60" aria-label="Cerrar resumen" onClick={() => verResumen('visto')}>
              <X />
            </button>
          </div>
        )}
        <Chat
          mensajes={mensajes}
          jugadores={estado.jugadores}
          personajes={estado.personajes}
          yo={estado.yo}
          nuevosDesde={nuevosDesde.current ?? 0}
          parcial={parcial}
          pensando={estado.juego.dm === 'pensando'}
          leer={leer}
          antes={!estado.juego.iniciada ? <SalaEspera estado={estado} enlace={enlace} marcarListo={(v) => void sala.marcarListo(v)} ajustarSesion={sala.ajustarSesion} /> : undefined}
        />
      </div>
      {!personaje && (
        <button
          type="button"
          onClick={() => (compu ? abrirPestana('hoja') : setSeccion('hoja'))}
          className="destello relative z-20 flex flex-none items-center justify-center gap-2 bg-oro px-4 py-3 font-extrabold text-oro-tinta"
        >
          <UserRound /> Aún no tienes personaje: crea uno o elige uno listo
        </button>
      )}
      <BarraAcciones
        estado={estado}
        esAnfitrion={esAnfitrion}
        tengoPersonaje={!!personaje}
        accion={sala.accion}
        tirarPendiente={sala.tirarPendiente}
        forzar={sala.forzar}
        reintentar={sala.reintentar}
        iniciar={() => sala.anfitrion({ accion: 'iniciar' })}
        reanudar={() => sala.anfitrion({ accion: 'pausar', valor: false })}
        tirar={sala.tirar}
        abrirVotacion={sala.abrirVotacion}
        votar={sala.votar}
        cerrarVotacion={sala.cerrarVotacion}
        ayudar={sala.ayudar}
        giro={sala.giro}
        preparado={sala.preparado}
        tomarBotin={sala.tomarBotin}
        saltar={sala.saltar}
        borrador={borrador}
        teclado={teclado}
        bajita={bajita}
      />
    </>
  );

  const ventanas = (
    <>
      {menu === 'anfitrion' && <Anfitrion estado={estado} anfitrion={sala.anfitrion} ajustarSesion={sala.ajustarSesion} cerrar={() => setMenu(null)} />}
      {menu === 'invitar' && enlace && (
        <Ventana titulo="Invita a tus amigos" Icono={UserPlus} familia="bosque" ancho="30rem" cerrar={() => setMenu(null)}>
          <InvitarConQR enlace={enlace} enVentana />
        </Ventana>
      )}
      {menu === 'menu' && (
        // El aviso de «cerrada» puede llegar cuando ya se abrió la siguiente ventana: solo se quita si sigue siendo el menú.
        <Ventana titulo={estado.campana.nombre} Icono={IconoD20 as unknown as Icono} ancho="26rem" cerrar={() => setMenu((m) => (m === 'menu' ? null : m))}>
          {(salir) => {
            const ir = (f: () => void) => () => {
              salir();
              setTimeout(f, 190);
            };
            return (
              <div className="grid gap-1">
                {esAnfitrion && <Opcion Icono={Crown} familia="oro" titulo="Menú del anfitrión" nota="Pausar, deshacer, terminar la sesión…" onClick={ir(() => setMenu('anfitrion'))} />}
                {enlace && <Opcion Icono={UserPlus} familia="bosque" titulo="Invitar amigos" nota="Enlace y código QR" onClick={ir(() => setMenu('invitar'))} />}
                <Opcion Icono={Images} familia="rosa" titulo="Imágenes" nota="Subir y mostrar mapas y retratos" onClick={ir(() => setSeccion('imagenes'))} />
                <Opcion Icono={BookOpenText} familia="turquesa" titulo="Glosario" nota="Qué significa cada palabra" onClick={ir(() => setAyuda('glosario'))} />
                <Opcion Icono={CircleQuestionMark} familia="cielo" titulo="Cómo se juega" nota="El tutorial, en cinco pasos" onClick={ir(() => setAyuda('tutorial'))} />
                <div className="my-1 border-t border-linea" />
                {voz.disponible() && (
                  <Interruptor activo={vozAuto} cambiar={alternarVoz} Icono={Speech} ayuda="Lee solas las narraciones">
                    Que el DM hable
                  </Interruptor>
                )}
                <Interruptor activo={conSonido} cambiar={alternarSonido} Icono={conSonido ? Volume2 : VolumeX}>
                  Sonido de dados
                </Interruptor>
                <div className="my-1 border-t border-linea" />
                <Opcion Icono={House} familia="piedra" titulo="Salir al inicio" onClick={() => navegar('/')} />
              </div>
            );
          }}
        </Ventana>
      )}
      {resumen === 'abierto' && (
        <Ventana
          titulo="Anteriormente en su aventura…"
          Icono={BookMarked}
          familia="oro"
          cerrar={() => setResumen('visto')}
          pie={(salir) => (
            <Boton className="w-full" onClick={salir}>
              Seguir la aventura
            </Boton>
          )}
        >
          <div className="pergamino narracion p-5 whitespace-pre-wrap">{estado.campana.resumen}</div>
        </Ventana>
      )}
      {ayuda === 'tutorial' && (
        <Tutorial
          cerrar={() => {
            local.guardar('tutorial-visto', true);
            setAyuda(null);
          }}
        />
      )}
      {ayuda === 'glosario' && <Glosario cerrar={() => setAyuda(null)} />}
      {!personaje && preguntarHeroe && !ayuda && <ElegirEnLaMesa campanaId={campanaId} cerrar={() => setPreguntarHeroe(false)} />}
      {dado && (
        <DadoAnimado
          t={dado}
          alCaer={() => setRodando(null)}
          cerrar={() => {
            setDado(null);
            setRodando(null);
          }}
        />
      )}
      {capitulo && !combateNuevo && <TituloCapitulo lugar={capitulo.lugar} objetivo={capitulo.objetivo} cerrar={() => setCapitulo(null)} />}
      {combateNuevo && <AnuncioCombate cerrar={() => setCombateNuevo(false)} />}
    </>
  );

  const sinRed = !conectado && (
    <p className="flex flex-none items-center justify-center gap-2 bg-rubi px-3 py-1.5 text-sm font-bold text-white" role="alert">
      <WifiOff /> Sin conexión. Reintentando…
    </p>
  );

  /* ---------- Computadora: escenario · historia · carpeta ---------- */
  if (compu) {
    const abierta = pestana && SECCIONES[pestana];
    return (
      <div className="flex h-full flex-col">
        <header className="barra-mesa relative z-20 flex h-14 flex-none items-center gap-1 px-4 shadow-[0_6px_18px_-10px_rgb(44_37_54/0.7)]">
          <button type="button" onClick={() => navegar('/')} className="mr-2 flex min-w-0 items-center gap-2.5 rounded-xl py-1 pr-3" aria-label="Ir al inicio" title="Ir al inicio">
            <IconoD20 className="size-8! text-[#ffd873]" />
            <span className="titulo truncate text-[1.6rem]">{estado.campana.nombre}</span>
          </button>
          <span className="pastilla bg-white/20 text-white">{NOMBRE_TONO[estado.campana.tono]}</span>
          <span className="flex-1" />
          {voz.disponible() && <BotonBarra Icono={Speech} texto={vozAuto ? 'Voz: sí' : 'Voz'} activo={vozAuto} onClick={alternarVoz} titulo={vozAuto ? 'El DM habla en voz alta' : 'Que el DM hable en voz alta'} />}
          <BotonBarra Icono={conSonido ? Volume2 : VolumeX} texto="Sonido" activo={conSonido} onClick={alternarSonido} titulo={conSonido ? 'Silenciar dados' : 'Activar sonido de dados'} />
          <BotonBarra Icono={BookOpenText} texto="Glosario" onClick={() => setAyuda('glosario')} />
          <BotonBarra Icono={CircleQuestionMark} texto="Cómo se juega" onClick={() => setAyuda('tutorial')} />
          {esAnfitrion && (
            <Boton tam="chico" className="ml-2" onClick={() => setMenu('anfitrion')}>
              <Crown /> Anfitrión
            </Boton>
          )}
        </header>
        {sinRed}
        <div className="relative flex min-h-0 flex-1">
          <aside className={`flex-none border-r-2 border-linea transition-[width] duration-300 ease-out ${amplio ? 'w-[min(52vw,56rem)]' : ancha ? 'w-[clamp(310px,25vw,400px)]' : 'w-[300px]'}`} aria-label="Escenario">
            <EscenarioColumna estado={estado} ambiente={ambiente} moverFicha={sala.moverFicha} amplio={amplio} ampliar={ampliar} enlace={estado.juego.iniciada ? enlace : null} tocarEnemigo={tocarEnemigo} />
          </aside>
          <section className="flex min-w-0 flex-1 flex-col" aria-label="Historia">
            {historia}
          </section>
          {/* Carpeta de pestañas: en pantallas anchas empuja la historia; en medianas, se abre encima. */}
          {abierta && pestana && (
            <aside
              key={pestana}
              className={`fam-${abierta.familia} anim-derecha flex w-[min(24.5rem,42vw)] flex-none flex-col border-l-2 border-linea bg-fondo ${ancha && !amplio ? '' : 'absolute inset-y-0 right-19 z-20 shadow-[-24px_0_50px_-24px_rgb(44_37_54/0.55)]'}`}
              aria-label={abierta.nombre}
            >
              <h2 className="flex flex-none items-center gap-2.5 py-2 pr-2 pl-4 text-white" style={{ background: 'var(--f)' }}>
                <abierta.Icono className="size-6!" />
                <span className="titulo flex-1 text-2xl">{abierta.nombre}</span>
                <button type="button" onClick={() => abrirPestana(null)} className="redondo size-10 hover:bg-white/20" aria-label="Cerrar panel">
                  <X />
                </button>
              </h2>
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4">{contenido(pestana)}</div>
            </aside>
          )}
          <nav role="tablist" aria-orientation="vertical" aria-label="Carpeta" className="flex w-19 flex-none flex-col gap-2 border-l-2 border-linea bg-white py-3 pr-1.5">
            {(Object.keys(SECCIONES) as Seccion[]).map((id) => {
              const s = SECCIONES[id];
              const activa = pestana === id;
              return (
                <button
                  key={id}
                  role="tab"
                  type="button"
                  aria-selected={activa}
                  onClick={() => abrirPestana(activa ? null : id)}
                  title={activa ? `Cerrar ${s.nombre}` : `Abrir ${s.nombre}`}
                  className={`fam-${s.familia} relative -ml-0.5 flex flex-col items-center gap-0.5 rounded-r-2xl py-2.5 text-xs font-extrabold transition-[background-color,color,transform] duration-150 ${activa ? 'bg-[var(--f)] text-white' : 'bg-[var(--f-claro)] text-[var(--f-tinta)] hover:translate-x-1'}`}
                >
                  <s.Icono className="size-6!" /> {s.nombre}
                  {id === 'hoja' && !activa && subeNivel && <SubeNivel className="top-0.5 right-1.5" />}
                </button>
              );
            })}
          </nav>
        </div>
        {ventanas}
      </div>
    );
  }

  /* ---------- Celular y tableta: franja arriba, una sección a la vez, barra abajo ---------- */
  const NAV: (Seccion | null)[] = conMagia ? [null, 'hoja', 'mochila', 'magia', 'diario'] : [null, 'hoja', 'mochila', 'diario', 'imagenes'];
  return (
    <div className="flex h-full flex-col">
      <EscenarioFranja estado={estado} ambiente={ambiente} moverFicha={sala.moverFicha} compacta={teclado || bajita || !!seccion} seccion={seccion ? SECCIONES[seccion] : undefined} plegada={plegada} plegar={plegar} abrirMenu={() => setMenu('menu')} tocarEnemigo={tocarEnemigo} />
      {sinRed}
      <section className={`min-h-0 min-w-0 flex-1 flex-col ${seccion ? 'hidden' : 'flex'}`} aria-label="Historia">
        {historia}
      </section>
      {seccion && (
        <section key={seccion} className="anim-subir flex min-h-0 flex-1 flex-col" aria-label={SECCIONES[seccion].nombre}>
          <div className="mx-auto min-h-0 w-full max-w-2xl flex-1 overflow-y-auto overscroll-contain p-4 pb-8">{contenido(seccion)}</div>
        </section>
      )}
      {!teclado && (
        <nav className="relative z-20 grid flex-none grid-cols-5 border-t-2 border-linea bg-white px-1 pb-[env(safe-area-inset-bottom)]" aria-label="Secciones">
          {NAV.map((id) => {
            const s = id ? SECCIONES[id] : { nombre: 'Aventura', Icono: hayCombate ? Swords : (IconoD20 as unknown as Icono), familia: 'amb' as Familia };
            const activa = seccion === id;
            const aviso = !id && seccion !== null && meToca;
            const sube = id === 'hoja' && !activa && subeNivel;
            return (
              <button key={id ?? 'aventura'} type="button" onClick={() => setSeccion(id)} aria-current={activa ? 'page' : undefined} className={`fam-${s.familia} relative flex min-h-14 min-w-0 flex-col items-center justify-center gap-0.5 py-1`}>
                <span className={`flex h-7.5 w-14 items-center justify-center rounded-full transition-[background-color,color,transform] duration-200 ${activa ? 'bg-[var(--f)] text-white' : 'text-tinta-3'}`}>
                  <s.Icono className="size-5.5!" />
                </span>
                <span className={`max-w-full truncate text-[0.72rem] leading-none font-extrabold ${activa ? 'text-[var(--f-tinta)]' : 'text-tinta-3'}`}>{s.nombre}</span>
                {aviso && <span className="anim-latir absolute top-0.5 right-[22%] size-3.5 rounded-full border-2 border-white bg-rubi" role="img" aria-label="Te toca" />}
                {sube && <SubeNivel className="top-0 right-[16%]" />}
              </button>
            );
          })}
        </nav>
      )}
      {ventanas}
    </div>
  );
}

/** Estrella en «Hoja»: ya puede subir de nivel. */
const SubeNivel = ({ className }: { className: string }) => (
  <span className={`anim-latir absolute flex size-5 items-center justify-center rounded-full border-2 border-white bg-oro text-oro-tinta ${className}`} role="img" aria-label="Puedes subir de nivel">
    <Star className="size-3! fill-current" />
  </span>
);

function BotonBarra({ Icono, texto, onClick, activo, titulo }: { Icono: Icono; texto: string; onClick: () => void; activo?: boolean; titulo?: string }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={activo} title={titulo ?? texto} className={`flex min-h-10 items-center gap-1.5 rounded-xl px-2.5 text-sm font-bold transition-colors hover:bg-white/20 ${activo === false ? 'opacity-75' : ''}`}>
      <Icono /> <span className="hidden lg:inline">{texto}</span>
    </button>
  );
}

function Opcion({ Icono, familia, titulo, nota, onClick }: { Icono: Icono; familia: Familia; titulo: string; nota?: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className={`fam-${familia} flex items-center gap-3 rounded-2xl px-2 py-2 text-left transition-colors hover:bg-[var(--f-claro)] active:bg-[var(--f-claro)]`}>
      <span className="insignia size-10 rounded-xl text-lg" aria-hidden>
        <Icono />
      </span>
      <span className="leading-tight">
        <strong className="block">{titulo}</strong>
        {nota && <span className="text-sm text-tinta-3">{nota}</span>}
      </span>
    </button>
  );
}
