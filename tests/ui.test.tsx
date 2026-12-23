import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import pregenerados from '../content/pregenerados.json';
import { CLASES, RAZAS } from '../src/shared/contenido';
import { Personaje } from '../src/shared/personaje';
import { personajeSorpresa } from '../src/client/generadores';
import { Hoja } from '../src/client/components/Hoja';
import { MiPersonaje } from '../src/client/components/MiPersonaje';
import { PasoCaracteristicas, PasoClase, PasoRaza } from '../src/client/pages/asistente/Pasos1a3';
import { PasoEquipo, PasoIdentidad, PasoResumen, PasoTrasfondo } from '../src/client/pages/asistente/Pasos4a7';

const nada = () => {};

/** Renderiza en el servidor: atrapa errores de pantalla sin navegador. */
describe('pantallas del personaje', () => {
  it('la hoja se muestra para cada pregenerado', () => {
    for (const { personaje } of pregenerados) {
      const p = Personaje.parse(personaje);
      const html = renderToString(<Hoja p={p} />);
      expect(html).toContain(p.nombre.replace('«', '&#171;').split(' ')[0]);
      expect(html).toContain('CA');
    }
  });

  it('cada paso del asistente se dibuja con personajes de todas las razas y clases', () => {
    const vistos = new Set<string>();
    for (let i = 0; i < 80; i++) {
      const p = personajeSorpresa();
      vistos.add(p.raza).add(p.clase);
      for (const el of [
        <PasoRaza p={p} cambiar={nada} />,
        <PasoClase p={p} cambiar={nada} />,
        <PasoCaracteristicas p={p} cambiar={nada} tiradas={null} setTiradas={nada} />,
        <PasoTrasfondo p={p} cambiar={nada} />,
        <PasoEquipo p={p} cambiar={nada} />,
        <PasoIdentidad p={p} cambiar={nada} />,
        <PasoResumen p={p} />,
      ])
        expect(renderToString(el).length).toBeGreaterThan(100);
    }
    expect(vistos.size).toBeGreaterThan(RAZAS.length + CLASES.length - 4);
  });

  it('el asistente aguanta un personaje vacío', () => {
    const vacio = { ...personajeSorpresa(), raza: '', clase: '', trasfondo: '', subraza: undefined, equipo: [], habilidades: [], trucos: [], conjuros: [] };
    expect(renderToString(<PasoRaza p={vacio} cambiar={nada} />)).toContain('Elfo');
    expect(renderToString(<Hoja p={vacio} compacta />)).toContain('Elige raza y clase');
    expect(renderToString(<PasoResumen p={vacio} />)).toContain('Raza desconocida');
  });

  it('sin personaje ofrece los 6 pregenerados', () => {
    const html = renderToString(<MiPersonaje campanaId="x" />);
    expect(html).toContain('Crear paso a paso');
    expect(html.match(/Dorna|Breña|Aelith|Grusha|Zarel|Tob/g)?.length).toBeGreaterThanOrEqual(6);
  });
});
