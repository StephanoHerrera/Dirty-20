import { navegar } from '../api';
import { Boton, Tarjeta } from '../ui';

export function Creditos() {
  return (
    <main className="mx-auto max-w-2xl space-y-6 px-4 py-10">
      <h1 className="font-serif text-4xl text-amber-300">Créditos</h1>
      <Tarjeta titulo="Reglas y contenido">
        <div className="space-y-3 text-stone-200">
          <p>
            Esta obra incluye materiales extraídos del Documento de referencia del sistema 5.1 ("SRD 5.1") de Wizards of the Coast LLC, que está
            disponible en{' '}
            <a className="text-amber-300 underline" href="https://dnd.wizards.com/es/resources/systems-reference-document" target="_blank" rel="noreferrer">
              https://dnd.wizards.com/es/resources/systems-reference-document
            </a>
            . El SRD 5.1 tiene la licencia Creative Commons Atribución/Reconocimiento 4.0 Licencia Pública Internacional, que está disponible en{' '}
            <a className="text-amber-300 underline" href="https://creativecommons.org/licenses/by/4.0/legalcode.es" target="_blank" rel="noreferrer">
              https://creativecommons.org/licenses/by/4.0/legalcode.es
            </a>
            .
          </p>
          <p className="text-sm text-stone-400">
            Las reglas se simplificaron para esta mesa (distancias por zonas, sin peso ni componentes materiales) y los textos de rasgos se resumieron
            en lenguaje sencillo. Los trasfondos, personajes pregenerados, aventuras, glosario y generador de nombres son material original de este
            proyecto.
          </p>
        </div>
      </Tarjeta>
      <Boton variante="secundario" onClick={() => (history.length > 1 ? history.back() : navegar('/'))}>
        ← Volver
      </Boton>
    </main>
  );
}
