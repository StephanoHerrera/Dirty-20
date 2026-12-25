import { useEffect, useRef, useState } from 'react';
import { api, navegar, recordarCampana } from '../api';
import { useSala } from '../useSala';
import { Chat } from '../components/Chat';
import { sonido } from '../sonido';
import { AvisoError, Boton, Pantalla, Tarjeta } from '../ui';
import { FormEntrar } from './FormEntrar';
import type { Mensaje } from '../../shared/types';
import { MiPersonaje } from '../components/MiPersonaje';
import { ElegirEnLaMesa } from '../components/ElegirHeroe';
import { misPersonajes } from '../biblioteca';
import { Grupo } from '../components/Grupo';
import { BarraAcciones } from '../components/BarraAcciones';
import { Conjuros, Diario, Inventario } from '../components/Paneles';
import { Anfitrion } from '../components/Anfitrion';
import { NOMBRE_TONO } from '../../shared/juego';
import { Escena } from '../components/Escena';
import { VistaEscena } from '../components/VistaEscena';
import { Biblioteca } from '../components/Biblioteca';
import { Glosario, Tutorial } from '../components/Ayuda';
import { local, urlImagen } from '../api';
import { avisarTurno, voz } from '../efectos';
import { DadoAnimado, SalaEspera, TituloCapitulo, type TiradaEnPantalla } from '../components/Espectaculo';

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

  if (error) {
    return (
      <Pantalla>
        <AvisoError texto={error} />
        <Boton variante="secundario" onClick={() => navegar('/')}>Volver al inicio</Boton>
      </Pantalla>
    );
  }
  if (!info) return <Pantalla><p className="text-center text-stone-400">Cargando…</p></Pantalla>;
  if (!info.yo) {
    return (
      <Pantalla>
        <Tarjeta titulo={info.nombre}>
          <FormEntrar campanaId={campanaId} texto="Entra con tu nombre y PIN." alEntrar={cargar} />
        </Tarjeta>
      </Pantalla>
    );
  }
  return <Sala campanaId={campanaId} />;
}

function Sala({ campanaId }: { campanaId: string }) {
  const yoRef = useRef<string | null>(null);
  const [dado, setDado] = useState<TiradaEnPantalla | null>(null);
  const [capitulo, setCapitulo] = useState<{ lugar: string; objetivo: string } | null>(null);
  const [vozAuto, setVozAuto] = useState(voz.automatica());
  const alMensaje = (m: Mensaje) => {
    if (m.tipo === 'tirada' && m.tirada) {
      sonido.dados(m.tirada.natural20 ? 'veinte' : m.tirada.natural1 ? 'uno' : 'normal');
      // El dado rueda en pantalla para tus tiradas, y para un 20 o un 1 de cualquiera.
      if (m.autorId === yoRef.current || m.tirada.natural20 || m.tirada.natural1) setDado({ clave: m.id, autor: m.autor, tirada: m.tirada });
    }
    if (m.tipo === 'narracion' && voz.automatica()) voz.leer(m.texto);
  };
  const sala = useSala(campanaId, alMensaje);
  const { estado, conectado, error, parcial } = sala;
  yoRef.current = estado?.yo ?? null;

  // ¿Le toca a este jugador? (tirada pedida, su turno en combate, o el DM solo lo espera a él o a ella)
  const j = estado?.juego;
  const miPj = estado?.personajes.find((x) => x.jugadorId === estado.yo);
  const yaActue = !!j?.acciones.some((a) => a.jugadorId === estado?.yo);
  const enTurno = j?.combate?.orden[j.combate.turno];
  const meToca =
    !!estado &&
    !!j &&
    !estado.pausada &&
    (j.tiradasPendientes.some((t) => t.jugadorId === estado.yo) ||
      (!!miPj && enTurno?.tipo === 'pj' && enTurno.id === miPj.id && !yaActue) ||
      (!!miPj && !j.combate && j.dm === 'libre' && j.acciones.length > 0 && !yaActue));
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
  const [conSonido, setConSonido] = useState(sonido.activo());
  const [copiado, setCopiado] = useState(false);
  const [pestana, setPestana] = useState<Pestana>('hoja');
  // En computadora el panel derecho se pliega en una barra de pestañas tipo carpeta: se abre al tocar una.
  const [panelAbierto, setPanelAbierto] = useState(() => local.leer('panel-abierto', false));
  // Al entrar sin personaje, si tienes alguno en «Mis personajes», se pregunta con cuál juegas.
  const [preguntarHeroe, setPreguntarHeroe] = useState(() => misPersonajes().length > 0);
  const abrirPestana = (id: Pestana) => {
    const abrir = !(panelAbierto && pestana === id);
    setPestana(id);
    setPanelAbierto(abrir);
    local.guardar('panel-abierto', abrir);
  };
  const [menu, setMenu] = useState(false);
  // «escena»: imagen grande arriba, chat y dados rápidos abajo. «chat»: la escena compacta.
  const [modo, setModo] = useState<'escena' | 'chat'>(() => local.leer('vista-mesa', 'escena'));
  const cambiarModo = () => {
    const nuevo = modo === 'escena' ? 'chat' : 'escena';
    local.guardar('vista-mesa', nuevo);
    setModo(nuevo);
  };
  const [plegada, setPlegada] = useState(() => local.leer('escena-plegada', false));
  const plegar = () => {
    local.guardar('escena-plegada', !plegada);
    setPlegada(!plegada);
  };
  const [ayuda, setAyuda] = useState<'tutorial' | 'glosario' | null>(() => (local.leer('tutorial-visto', false) ? null : 'tutorial'));
  // En el celular se ve un panel a la vez, con pestañas abajo.
  const [vista, setVista] = useState<'mesa' | 'grupo' | 'panel'>('mesa');
  const [verResumen, setVerResumen] = useState(() => {
    try {
      return sessionStorage.getItem(`resumen-${campanaId}`) !== 'visto';
    } catch {
      return true;
    }
  });
  // Solo se animan los mensajes que llegan después de cargar (no el historial).
  const nuevosDesde = useRef<number | null>(null);
  if (estado && nuevosDesde.current === null) nuevosDesde.current = estado.mensajes.at(-1)?.id ?? 0;

  useEffect(() => {
    // Si el DM pide una tirada, se muestra la barra de acciones (en el celular, por si estaba en otra pestaña).
    if (estado?.juego.tiradasPendientes.some((t) => t.jugadorId === estado.yo)) document.getElementById('que-haces')?.scrollIntoView({ block: 'nearest' });
  }, [estado?.juego.tiradasPendientes.length]);

  if (error) {
    return (
      <Pantalla>
        <AvisoError texto={error} />
        <Boton variante="secundario" onClick={() => navegar('/')}>
          Volver al inicio
        </Boton>
      </Pantalla>
    );
  }
  if (!estado) return <Pantalla><p className="text-center text-stone-400">Conectando con la mesa…</p></Pantalla>;

  const esAnfitrion = estado.campana.anfitrionId === estado.yo;
  const miPersonaje = estado.personajes.find((x) => x.jugadorId === estado.yo)?.personaje;
  // Con URL_PUBLICA el enlace sirve aunque el anfitrión abra la mesa como localhost.
  const enlace = estado.campana.invitacion ? `${estado.campana.urlPublica ?? location.origin}/unirse/${estado.campana.invitacion}` : null;
  // Solo el resumen de verdad: la última narración ya se ve en el chat.
  const anteriormente = estado.campana.resumen;
  // Fondo fijo del lugar: se ve tenue detrás del chat.
  const fondo = estado.imagenes.find((i) => i.id === estado.juego.escena.fondoId && i.tipo !== 'mapa');

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center gap-x-1.5 border-b border-stone-800/80 bg-stone-950/70 px-3 py-1.5 shadow-[0_6px_20px_-14px_rgb(0_0_0/0.8)] backdrop-blur sm:gap-x-3 sm:px-4">
        <button onClick={() => navegar('/')} className="font-serif text-xl text-amber-300" aria-label="Ir al inicio">
          🎲
        </button>
        <h1 className="min-w-0 flex-1 truncate font-serif text-lg sm:text-xl">
          {estado.campana.nombre} <span className="hidden text-sm text-stone-400 sm:inline">· {NOMBRE_TONO[estado.campana.tono]}</span>
        </h1>
        {!conectado && <span className="rounded bg-red-900 px-2 py-0.5 text-sm">Reconectando…</span>}
        <button
          onClick={() => {
            sonido.alternar();
            setConSonido(sonido.activo());
          }}
          className="rounded-full px-2.5 py-1 hover:bg-stone-800"
          aria-label={conSonido ? 'Silenciar dados' : 'Activar sonido de dados'}
          aria-pressed={!conSonido}
        >
          {conSonido ? '🔊' : '🔇'}
        </button>
        {voz.disponible() && (
          <button
            onClick={() => {
              voz.alternarAutomatica();
              setVozAuto(voz.automatica());
            }}
            className={`rounded-full px-2.5 py-1 text-sm hover:bg-stone-800 ${vozAuto ? 'text-amber-300' : ''}`}
            aria-pressed={vozAuto}
            aria-label={vozAuto ? 'Dejar de leer en voz alta al DM' : 'Leer en voz alta al DM'}
            title={vozAuto ? 'El DM habla en voz alta' : 'Que el DM hable en voz alta'}
          >
            🗣️<span className="hidden sm:inline"> {vozAuto ? 'Voz: sí' : 'Voz'}</span>
          </button>
        )}
        <button
          onClick={cambiarModo}
          className="rounded-full px-2.5 py-1 text-sm hover:bg-stone-800"
          aria-label={modo === 'escena' ? 'Cambiar a vista de chat' : 'Cambiar a vista de escena'}
        >
          {modo === 'escena' ? '💬' : '🖼️'}
          <span className="hidden sm:inline"> {modo === 'escena' ? 'Vista chat' : 'Vista escena'}</span>
        </button>
        <button onClick={() => setAyuda('glosario')} className="rounded-full px-2.5 py-1 text-sm hover:bg-stone-800" aria-label="Abrir glosario">
          📖<span className="hidden sm:inline"> Glosario</span>
        </button>
        <button onClick={() => setAyuda('tutorial')} className="rounded-full px-2.5 py-1 text-sm hover:bg-stone-800" aria-label="Ver tutorial">
          ❓<span className="hidden sm:inline"> Tutorial</span>
        </button>
        {esAnfitrion && (
          <Boton variante="secundario" className="py-1 text-sm" onClick={() => setMenu(true)}>
            ⚙️<span className="hidden sm:inline"> Anfitrión</span>
          </Boton>
        )}
      </header>
      {!miPersonaje && preguntarHeroe && <ElegirEnLaMesa campanaId={campanaId} cerrar={() => setPreguntarHeroe(false)} />}
      {menu && <Anfitrion estado={estado} anfitrion={sala.anfitrion} ajustarSesion={sala.ajustarSesion} cerrar={() => setMenu(false)} />}
      {dado && <DadoAnimado t={dado} cerrar={() => setDado(null)} />}
      {capitulo && <TituloCapitulo lugar={capitulo.lugar} objetivo={capitulo.objetivo} cerrar={() => setCapitulo(null)} />}
      {ayuda === 'tutorial' && (
        <Tutorial
          cerrar={() => {
            local.guardar('tutorial-visto', true);
            setAyuda(null);
          }}
        />
      )}
      {ayuda === 'glosario' && <Glosario cerrar={() => setAyuda(null)} />}

      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <aside className={`${vista === 'grupo' ? 'flex-1' : 'hidden'} overflow-y-auto p-4 md:block md:w-64 md:flex-none md:border-r md:border-stone-800`} aria-label="Grupo">
          <Grupo estado={estado} />
          {enlace && (
            <div className="mt-4 space-y-2 text-sm">
              <p className="text-stone-300">💌 Invita a tus amigos con este enlace:</p>
              <input readOnly value={enlace} className="w-full rounded bg-stone-900 px-2 py-1 text-stone-300" onFocus={(e) => e.target.select()} aria-label="Enlace de invitación" />
              <Boton
                variante="secundario"
                className="w-full text-sm"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(enlace);
                    setCopiado(true);
                    setTimeout(() => setCopiado(false), 2000);
                  } catch {
                    /* el usuario puede copiar a mano */
                  }
                }}
              >
                {copiado ? '✅ ¡Copiado!' : '📋 Copiar enlace'}
              </Boton>
            </div>
          )}
        </aside>

        <section className={`${vista === 'mesa' ? 'flex' : 'hidden'} min-h-0 min-w-0 flex-1 flex-col md:flex`} aria-label="Mesa">
          {modo === 'escena' ? (
            <div className={`${plegada ? '' : 'h-[36%] min-h-44 md:h-[45%] md:min-h-56'} flex-none border-b border-stone-800`}>
              <VistaEscena campanaId={campanaId} estado={estado} moverFicha={sala.moverFicha} plegada={plegada} plegar={plegar} />
            </div>
          ) : (
            <Escena estado={estado} moverFicha={sala.moverFicha} />
          )}
          {verResumen && anteriormente && (
            <div className="m-3 rounded-xl border border-amber-700 bg-amber-950/30 p-3">
              <div className="flex items-start justify-between gap-2">
                <h2 className="font-serif text-lg text-amber-200">Anteriormente en su aventura…</h2>
                <button
                  className="text-stone-400 hover:text-stone-100"
                  aria-label="Cerrar resumen"
                  onClick={() => {
                    setVerResumen(false);
                    try {
                      sessionStorage.setItem(`resumen-${campanaId}`, 'visto');
                    } catch {
                      /* sin almacenamiento */
                    }
                  }}
                >
                  ✕
                </button>
              </div>
              <p className="whitespace-pre-wrap font-serif text-stone-100">{anteriormente}</p>
            </div>
          )}
          {!miPersonaje && (
            <div className="m-3 rounded-xl border border-amber-700 bg-amber-950/40 p-3 text-sm">
              Aún no tienes personaje.{' '}
              <button
                className="font-semibold text-amber-300 underline"
                onClick={() => {
                  setPestana('hoja');
                  setPanelAbierto(true);
                  setVista('panel');
                }}
              >
                Crea uno o elige uno listo
              </button>
              .
            </div>
          )}
          <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
            {fondo && (
              <div
                aria-hidden
                className="pointer-events-none absolute inset-0 bg-cover bg-center opacity-20"
                style={{ backgroundImage: `url(${urlImagen(fondo.id)})` }}
              />
            )}
            <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
              {!estado.juego.iniciada && <SalaEspera estado={estado} enlace={enlace} marcarListo={(v) => void sala.marcarListo(v)} ajustarSesion={sala.ajustarSesion} />}
              <Chat
                mensajes={estado.mensajes}
                jugadores={estado.jugadores}
                nuevosDesde={nuevosDesde.current ?? 0}
                parcial={parcial}
                leer={voz.disponible() ? (texto) => voz.leer(texto) : undefined}
              />
            </div>
          </div>
          <BarraAcciones
            estado={estado}
            esAnfitrion={esAnfitrion}
            tengoPersonaje={!!miPersonaje}
            accion={sala.accion}
            tirarPendiente={sala.tirarPendiente}
            forzar={sala.forzar}
            reintentar={sala.reintentar}
            iniciar={() => sala.anfitrion({ accion: 'iniciar' })}
            tirar={sala.tirar}
            abrirVotacion={sala.abrirVotacion}
            votar={sala.votar}
            cerrarVotacion={sala.cerrarVotacion}
            ayudar={sala.ayudar}
            giro={sala.giro}
            preparado={sala.preparado}
            tomarBotin={sala.tomarBotin}
            saltar={sala.saltar}
          />
        </section>

        {/* Panel personal. Celular: una vista completa con pestañas arriba. Computadora: carpeta plegable a la derecha. */}
        <aside
          className={`${vista === 'panel' ? 'flex flex-1' : 'hidden'} min-h-0 flex-col md:flex md:flex-none md:flex-row md:border-l md:border-stone-800`}
          aria-label="Panel personal"
        >
          <div role="tablist" className="flex overflow-x-auto border-b border-stone-800 md:hidden">
            {PESTANAS.map(([id, icono, t]) => (
              <button
                key={id}
                role="tab"
                aria-selected={pestana === id}
                onClick={() => setPestana(id)}
                className={`flex-1 px-2 py-2 text-sm whitespace-nowrap ${pestana === id ? 'border-b-2 border-amber-400 text-amber-200' : 'text-stone-400 hover:text-stone-200'}`}
              >
                {icono} {t}
              </button>
            ))}
          </div>
          <div className={`min-h-0 flex-1 flex-col md:w-96 md:flex-none md:bg-stone-900/40 ${panelAbierto ? 'flex' : 'flex md:hidden'}`}>
            <div className="hidden items-center justify-between border-b border-stone-800 px-4 py-2 md:flex">
              <h2 className="font-serif text-lg text-amber-200">{PESTANAS.find(([id]) => id === pestana)?.slice(1).join(' ')}</h2>
              <button onClick={() => abrirPestana(pestana)} className="rounded-full px-2.5 py-1 text-stone-400 hover:bg-stone-800 hover:text-stone-100" aria-label="Cerrar panel">
                ✕
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-4">
              {pestana === 'hoja' && (
                <MiPersonaje
                  campanaId={campanaId}
                  personaje={miPersonaje}
                  tirar={(etiqueta, modificador, dados) =>
                    void sala.tirar({ caras: (dados?.caras ?? 20) as 20, cantidad: dados?.cantidad ?? 1, modificador, modo: 'normal', etiqueta })
                  }
                />
              )}
              {pestana === 'inventario' && <Inventario p={miPersonaje} />}
              {pestana === 'conjuros' && <Conjuros p={miPersonaje} />}
              {pestana === 'diario' && <Diario juego={estado.juego} />}
              {pestana === 'imagenes' && <Biblioteca campanaId={campanaId} imagenes={estado.imagenes} yo={estado.yo} esAnfitrion={esAnfitrion} />}
            </div>
          </div>
          {/* Pestañas de carpeta (solo computadora) */}
          <div role="tablist" aria-orientation="vertical" aria-label="Panel" className="hidden w-16 flex-none flex-col gap-1 bg-stone-950 py-2 md:flex">
            {PESTANAS.map(([id, icono, t]) => {
              const activa = panelAbierto && pestana === id;
              return (
                <button
                  key={id}
                  role="tab"
                  aria-selected={activa}
                  aria-expanded={activa}
                  onClick={() => abrirPestana(id)}
                  title={activa ? `Cerrar ${t}` : `Abrir ${t}`}
                  className={`-ml-px flex flex-col items-center gap-0.5 rounded-r-lg border border-l-0 px-1 py-2 text-[11px] leading-tight ${
                    activa ? 'border-amber-400/70 bg-stone-900 text-amber-200' : 'border-stone-800 bg-stone-900/40 text-stone-400 hover:bg-stone-800 hover:text-stone-100'
                  }`}
                >
                  <span className="text-xl" aria-hidden>
                    {icono}
                  </span>
                  {t}
                </button>
              );
            })}
          </div>
        </aside>
      </div>

      <nav className="flex border-t border-stone-800 bg-stone-950 md:hidden" aria-label="Secciones">
        {(
          [
            ['mesa', '🎲', 'Mesa'],
            ['grupo', '🛡️', 'Grupo'],
            ['panel', '📜', 'Mi hoja'],
          ] as const
        ).map(([id, icono, t]) => {
          const aviso = id === 'mesa' && vista !== 'mesa' && estado.juego.tiradasPendientes.some((x) => x.jugadorId === estado.yo);
          return (
            <button
              key={id}
              onClick={() => setVista(id)}
              aria-current={vista === id ? 'page' : undefined}
              className={`relative flex-1 py-1.5 text-xs ${vista === id ? 'text-amber-300' : 'text-stone-400'}`}
            >
              <span className="block text-xl" aria-hidden>
                {icono}
              </span>
              {t}
              {aviso && <span className="absolute top-1 right-1/4 h-3 w-3 rounded-full bg-red-500" aria-label="Te piden una tirada" />}
            </button>
          );
        })}
      </nav>
    </div>
  );
}

type Pestana = 'hoja' | 'inventario' | 'conjuros' | 'diario' | 'imagenes';
// Los dados ya están junto al chat; aquí solo lo personal.
const PESTANAS: [Pestana, string, string][] = [
  ['hoja', '📜', 'Mi hoja'],
  ['inventario', '🎒', 'Inventario'],
  ['conjuros', '✨', 'Conjuros'],
  ['diario', '📔', 'Diario'],
  ['imagenes', '🖼️', 'Imágenes'],
];
