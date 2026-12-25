import { useEffect, useRef, useState, type ReactNode } from 'react';
import { GLOSARIO } from '../../shared/contenido';
import { Boton } from '../ui';

function Dialogo({ titulo, cerrar, children, ancho = '40rem' }: { titulo: string; cerrar: () => void; children: ReactNode; ancho?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog ref={ref} onClose={cerrar} style={{ width: `min(${ancho}, calc(100vw - 1rem))` }} className="m-auto rounded-2xl border border-amber-700 bg-stone-950 p-0 text-stone-100 backdrop:bg-black/70">
      <div className="max-h-[90vh] space-y-4 overflow-y-auto p-5">
        <header className="flex items-center justify-between gap-2">
          <h2 className="font-serif text-2xl text-amber-300">{titulo}</h2>
          <Boton variante="fantasma" onClick={() => ref.current?.close()} aria-label="Cerrar">
            ✕
          </Boton>
        </header>
        {children}
      </div>
    </dialog>
  );
}

const PASOS: { titulo: string; texto: ReactNode }[] = [
  {
    titulo: '¡Bienvenido a la mesa!',
    texto: (
      <>
        <p>Van a vivir una aventura juntos. La IA hace de <strong>Dungeon Master (DM)</strong>: narra la historia, da vida a los personajes del mundo y decide qué pasa.</p>
        <p>No necesitas saber reglas: escribe lo que quieres hacer y el juego se encarga de los números.</p>
      </>
    ),
  },
  {
    titulo: '1. Tu personaje',
    texto: (
      <>
        <p>En la pestaña <strong>Mi hoja</strong> creas tu personaje paso a paso, eliges uno listo para jugar o le das a «Sorpréndeme».</p>
        <p>Las palabras subrayadas con puntitos se explican al tocarlas.</p>
      </>
    ),
  },
  {
    titulo: '2. ¿Qué haces?',
    texto: (
      <>
        <p>Abajo está la caja <strong>«¿Qué haces?»</strong>. Escribe como si fueras tu personaje: «Me acerco a la anciana y le pregunto por el molino».</p>
        <p>Toca una de las <strong>3 sugerencias</strong> o los botones rápidos si no sabes qué hacer. El DM responde cuando todos actuaron (o si alguien pulsa «Que el DM responda ya»).</p>
        <p>Para platicar sin que el DM lo lea, marca <strong>«Fuera del juego»</strong>.</p>
      </>
    ),
  },
  {
    titulo: '3. Los dados',
    texto: (
      <>
        <p>Cuando algo es incierto, el DM te pide una tirada y aparece un <strong>botón grande</strong> como «🎲 Tira Percepción (+3)». Tócalo: el resultado sale del servidor y nadie puede hacer trampa.</p>
        <p>Un <strong>20 natural</strong> es un éxito espectacular; un <strong>1 natural</strong>, un desastre. En la pestaña Dados puedes tirar libremente.</p>
      </>
    ),
  },
  {
    titulo: '4. El grupo y los combates',
    texto: (
      <>
        <p>A la izquierda (en el celular, en la pestaña <strong>Grupo</strong>) ves la vida, la armadura y el estado de todos.</p>
        <p>En combate aparece el orden de turnos: espera el tuyo. Si tu vida llega a 0, caes inconsciente y tiras salvaciones de muerte: ¡que tus amigos te curen!</p>
        <p>Si tienes dudas, abre el <strong>📖 Glosario</strong> arriba. ¡A jugar!</p>
      </>
    ),
  },
];

export function Tutorial({ cerrar }: { cerrar: () => void }) {
  const [i, setI] = useState(0);
  const paso = PASOS[i];
  return (
    <Dialogo titulo={paso.titulo} cerrar={cerrar}>
      <div className="space-y-3 text-lg leading-relaxed text-stone-200">{paso.texto}</div>
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm text-stone-400" aria-live="polite">
          Paso {i + 1} de {PASOS.length}
        </span>
        <div className="flex gap-2">
          {i > 0 && (
            <Boton variante="secundario" onClick={() => setI(i - 1)}>
              Anterior
            </Boton>
          )}
          {i < PASOS.length - 1 ? (
            <Boton autoFocus onClick={() => setI(i + 1)}>
              Siguiente
            </Boton>
          ) : (
            <Boton autoFocus onClick={cerrar}>
              ¡Entendido!
            </Boton>
          )}
        </div>
      </div>
    </Dialogo>
  );
}

export function Glosario({ cerrar }: { cerrar: () => void }) {
  const [buscar, setBuscar] = useState('');
  const n = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
  const lista = GLOSARIO.filter((g) => !buscar || n(g.termino + ' ' + g.texto).includes(n(buscar))).sort((a, b) => a.termino.localeCompare(b.termino, 'es'));
  return (
    <Dialogo titulo="📖 Glosario" cerrar={cerrar}>
      <label className="block">
        <span className="sr-only">Buscar</span>
        <input autoFocus value={buscar} onChange={(e) => setBuscar(e.target.value)} placeholder="Buscar: ventaja, CA, envenenado…" className="w-full rounded-xl border border-stone-600 bg-stone-950/60 focus:border-amber-400 px-3 py-2" />
      </label>
      <dl className="space-y-3">
        {lista.map((g) => (
          <div key={g.id}>
            <dt className="font-semibold text-amber-200">{g.termino}</dt>
            <dd className="text-stone-200">{g.texto}</dd>
          </div>
        ))}
        {lista.length === 0 && <p className="text-stone-400">No encontré nada con «{buscar}».</p>}
      </dl>
    </Dialogo>
  );
}
