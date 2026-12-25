import { useState } from 'react';
import { CARAS, type Caras, type PeticionTirada } from '../../shared/schemas';
import { formula } from '../../shared/dice';
import { Boton } from '../ui';

type Modo = PeticionTirada['modo'];

export function Dados({ tirar }: { tirar: (p: PeticionTirada) => Promise<{ ok: boolean; error?: string }> }) {
  const [caras, setCaras] = useState<Caras>(20);
  const [cantidad, setCantidad] = useState(1);
  const [modificador, setModificador] = useState(0);
  const [modo, setModo] = useState<Modo>('normal');
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const permiteVentaja = caras === 20 && cantidad === 1;
  const peticion: PeticionTirada = { caras, cantidad, modificador, modo: permiteVentaja ? modo : 'normal' };

  async function lanzar() {
    setOcupado(true);
    const r = await tirar(peticion);
    setError(r.ok ? null : (r.error ?? 'No se pudo tirar'));
    setOcupado(false);
  }

  const paso = (v: number, d: number, min: number, max: number) => Math.min(max, Math.max(min, v + d));

  return (
    <div className="space-y-3">
      <div role="radiogroup" aria-label="Tipo de dado" className="flex flex-wrap gap-1.5">
        {CARAS.map((c) => (
          <button
            key={c}
            role="radio"
            aria-checked={caras === c}
            onClick={() => setCaras(c)}
            className={`min-w-12 rounded-xl border px-2 py-1.5 font-semibold ${
              caras === c ? 'border-amber-400 bg-amber-400 text-stone-950' : 'border-stone-600 bg-stone-800 hover:bg-stone-700'
            }`}
          >
            d{c}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <Contador etiqueta="Cantidad" valor={cantidad} menos={() => setCantidad(paso(cantidad, -1, 1, 20))} mas={() => setCantidad(paso(cantidad, 1, 1, 20))} />
        <Contador
          etiqueta="Modificador"
          valor={modificador}
          signo
          menos={() => setModificador(paso(modificador, -1, -30, 30))}
          mas={() => setModificador(paso(modificador, 1, -30, 30))}
        />
      </div>

      <fieldset disabled={!permiteVentaja} className="flex flex-wrap gap-1.5 disabled:opacity-40" title={permiteVentaja ? '' : 'Solo con 1d20'}>
        <legend className="sr-only">Ventaja o desventaja</legend>
        {(['normal', 'ventaja', 'desventaja'] as const).map((m) => (
          <label
            key={m}
            className={`cursor-pointer rounded-xl border px-3 py-1 text-sm capitalize has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-amber-400 ${
              (permiteVentaja ? modo : 'normal') === m ? 'border-amber-400 text-amber-200' : 'border-stone-600 text-stone-300'
            }`}
          >
            <input type="radio" name="modo" className="sr-only" checked={(permiteVentaja ? modo : 'normal') === m} onChange={() => setModo(m)} />
            {m}
          </label>
        ))}
      </fieldset>

      <Boton onClick={lanzar} disabled={ocupado} className="w-full text-lg">
        🎲 Tirar {formula(peticion)}
      </Boton>
      {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
    </div>
  );
}

function Contador({ etiqueta, valor, menos, mas, signo }: { etiqueta: string; valor: number; menos: () => void; mas: () => void; signo?: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-sm text-stone-400">{etiqueta}</span>
      <button onClick={menos} aria-label={`Bajar ${etiqueta.toLowerCase()}`} className="h-8 w-8 rounded-md bg-stone-800 hover:bg-stone-700">
        −
      </button>
      <span className="w-8 text-center font-semibold tabular-nums" aria-live="polite">
        {signo && valor > 0 ? `+${valor}` : valor}
      </span>
      <button onClick={mas} aria-label={`Subir ${etiqueta.toLowerCase()}`} className="h-8 w-8 rounded-md bg-stone-800 hover:bg-stone-700">
        +
      </button>
    </div>
  );
}
