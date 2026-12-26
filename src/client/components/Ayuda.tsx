import { useState, type ReactNode } from 'react';
import { BookOpenText, ChevronLeft, ChevronRight, Dices, Feather, Search, Swords, UserRound, Users } from 'lucide-react';
import { GLOSARIO } from '../../shared/contenido';
import { ambienteDe } from '../ambiente';
import type { Familia, Icono } from '../iconos';
import { Boton, Ventana } from '../ui';
import { DadoPlano } from './Dados';
import { Paisaje } from './Paisaje';

/** Una muestra de cómo se ve cada cosa en la mesa, para reconocerla después. */
const Muestra = ({ Icono, familia, children }: { Icono: Icono; familia: Familia; children: ReactNode }) => (
  <li className={`aviso fam-${familia} flex items-center gap-3 px-3 py-2`}>
    <span className="insignia size-9" aria-hidden>
      <Icono />
    </span>
    <span className="min-w-0 flex-1 text-[0.95rem] leading-snug font-semibold">{children}</span>
  </li>
);

const PASOS: { titulo: string; lugar: string; texto: ReactNode }[] = [
  {
    titulo: 'Bienvenido a la mesa',
    lugar: 'La aldea',
    texto: (
      <>
        <p>
          Van a vivir una aventura juntos. La IA es el <strong>Dungeon Master (DM)</strong>: narra la historia, da vida a los personajes del mundo y decide qué pasa.
        </p>
        <p>No necesitas saber reglas: tú dices qué haces y el juego se encarga de los números.</p>
      </>
    ),
  },
  {
    titulo: 'Tu personaje',
    lugar: 'La taberna',
    texto: (
      <>
        <p>
          En <strong>Hoja</strong> creas tu personaje paso a paso o eliges uno listo para jugar.
        </p>
        <ul className="space-y-2">
          <Muestra Icono={Dices} familia="violeta">
            Todo número violeta se puede tocar para tirarlo.
          </Muestra>
          <Muestra Icono={BookOpenText} familia="turquesa">
            Las palabras subrayadas con puntitos se explican al tocarlas.
          </Muestra>
        </ul>
      </>
    ),
  },
  {
    titulo: '¿Qué haces?',
    lugar: 'El camino del río',
    texto: (
      <>
        <p>Abajo dices qué hace tu personaje. Escríbelo con tus palabras, toca una de las ideas del DM o usa los botones:</p>
        <ul className="space-y-2">
          <Muestra Icono={Swords} familia="rubi">
            <strong>Atacar</strong>: tocas al enemigo, eliges tu arma y la frase se escribe sola.
          </Muestra>
          <Muestra Icono={Feather} familia="oro">
            Cuando todos dijeron qué hacen, el DM cuenta lo que pasa.
          </Muestra>
        </ul>
        <p>Para platicar sin que el DM lo lea: «Más» y luego «Hablar fuera del juego».</p>
      </>
    ),
  },
  {
    titulo: 'Los dados',
    lugar: 'El círculo de piedras',
    texto: (
      <>
        <div className="flex justify-center gap-1.5 py-1">
          {[4, 6, 8, 10, 12, 20].map((c) => (
            <DadoPlano key={c} caras={c} valor={c} tam={46} />
          ))}
        </div>
        <p>
          Cuando algo es incierto, el DM te pide tirar y aparece <strong>un dado grande con lo que necesitas sacar</strong> y qué pasa si fallas. Tócalo. El resultado sale del servidor: nadie puede hacer trampa.
        </p>
        <p>
          Un <strong>20 natural</strong> es un éxito espectacular; un <strong>1 natural</strong>, un desastre.
        </p>
      </>
    ),
  },
  {
    titulo: 'El grupo y los combates',
    lugar: 'La torre de vigía',
    texto: (
      <>
        <ul className="space-y-2">
          <Muestra Icono={Users} familia="bosque">
            Cada quien es una medalla. El aro de color es su vida; tócala para ver más.
          </Muestra>
          <Muestra Icono={Swords} familia="rubi">
            En combate todo se pone rojo y los enemigos salen en hexágonos. La medalla dorada tiene el turno.
          </Muestra>
        </ul>
        <p>Si tu vida llega a 0, caes inconsciente: ¡que tus amigos te curen! Y si tienes dudas, abre el Glosario desde el menú.</p>
      </>
    ),
  },
];

export function Tutorial({ cerrar }: { cerrar: () => void }) {
  const [i, setI] = useState(0);
  const paso = PASOS[i];
  return (
    <Ventana
      titulo={paso.titulo}
      Icono={i === 1 ? UserRound : BookOpenText}
      ancho="34rem"
      cerrar={cerrar}
      sinMargen
      pie={(salir) => (
        <>
          <span className="flex flex-1 items-center gap-1.5" aria-live="polite">
            <span className="sr-only">
              Paso {i + 1} de {PASOS.length}
            </span>
            {PASOS.map((_, k) => (
              <span key={k} className={`h-2.5 rounded-full transition-all duration-300 ${k === i ? 'w-7 bg-amb' : 'w-2.5 bg-linea-2'}`} aria-hidden />
            ))}
          </span>
          {i > 0 && (
            <Boton variante="secundario" onClick={() => setI(i - 1)}>
              <ChevronLeft /> Atrás
            </Boton>
          )}
          {i < PASOS.length - 1 ? (
            <Boton onClick={() => setI(i + 1)}>
              Siguiente <ChevronRight />
            </Boton>
          ) : (
            <Boton onClick={salir}>¡A jugar!</Boton>
          )}
        </>
      )}
    >
      <div className="relative h-40 sm:h-48">
        <Paisaje ambiente={ambienteDe({ escena: { lugar: paso.lugar, objetivo: '' }, combate: null })} />
      </div>
      <div key={i} className="anim-subir space-y-3 p-5 text-[1.05rem]">
        {paso.texto}
      </div>
    </Ventana>
  );
}

export function Glosario({ cerrar }: { cerrar: () => void }) {
  const [buscar, setBuscar] = useState('');
  const n = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
  const lista = GLOSARIO.filter((g) => !buscar || n(g.termino + ' ' + g.texto).includes(n(buscar))).sort((a, b) => a.termino.localeCompare(b.termino, 'es'));
  return (
    <Ventana titulo="Glosario" Icono={BookOpenText} familia="turquesa" cerrar={cerrar}>
      <label className="relative block">
        <span className="sr-only">Buscar</span>
        <Search className="absolute top-1/2 left-3.5 -translate-y-1/2 text-tinta-3" aria-hidden />
        <input value={buscar} onChange={(e) => setBuscar(e.target.value)} placeholder="Buscar: ventaja, CA, envenenado…" className="campo pl-11" />
      </label>
      <dl className="mt-3 space-y-2">
        {lista.map((g) => (
          <div key={g.id} className="carta px-3.5 py-2.5">
            <dt className="titulo text-xl text-turquesa-tinta">{g.termino}</dt>
            <dd className="text-[0.97rem] text-tinta-2">{g.texto}</dd>
          </div>
        ))}
        {lista.length === 0 && <p className="py-6 text-center text-tinta-2">No encontré nada con «{buscar}».</p>}
      </dl>
    </Ventana>
  );
}
