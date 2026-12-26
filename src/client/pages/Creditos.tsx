import { ArrowLeft, ScrollText } from 'lucide-react';
import { navegar } from '../api';
import { Pantalla } from '../components/Portada';
import { Boton, Tarjeta } from '../ui';

const Enlace = ({ href }: { href: string }) => (
  <a className="font-bold break-words text-amb-tinta underline underline-offset-2" href={href} target="_blank" rel="noreferrer">
    {href}
  </a>
);

export function Creditos() {
  return (
    <Pantalla lugar="La biblioteca">
      <Tarjeta titulo="Reglas y contenido" Icono={ScrollText} familia="brasa">
        <div className="space-y-3">
          <p>
            Esta obra incluye materiales extraídos del Documento de referencia del sistema 5.1 ("SRD 5.1") de Wizards of the Coast LLC, que está
            disponible en <Enlace href="https://dnd.wizards.com/es/resources/systems-reference-document" />. El SRD 5.1 tiene la licencia Creative
            Commons Atribución/Reconocimiento 4.0 Licencia Pública Internacional, que está disponible en{' '}
            <Enlace href="https://creativecommons.org/licenses/by/4.0/legalcode.es" />.
          </p>
          <p className="text-[0.95rem] text-tinta-2">
            Las reglas se simplificaron para esta mesa (distancias por zonas, sin peso ni componentes materiales) y los textos de rasgos se resumieron
            en lenguaje sencillo. Los trasfondos, personajes pregenerados, aventuras, glosario, paisajes y generador de nombres son material original de
            este proyecto.
          </p>
          <p className="text-[0.95rem] text-tinta-2">
            Iconos de <Enlace href="https://lucide.dev" /> (licencia ISC). Letras Texturina, Alegreya y Nunito (licencia OFL 1.1).
          </p>
        </div>
      </Tarjeta>
      <Boton variante="secundario" className="self-start" onClick={() => (history.length > 1 ? history.back() : navegar('/'))}>
        <ArrowLeft /> Volver
      </Boton>
    </Pantalla>
  );
}
