import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import pregenerados from '../content/pregenerados.json';
import { CLASES, RAZAS } from '../src/shared/contenido';
import { validarPersonaje } from '../src/shared/personaje';
import { personajeCon } from '../src/client/generadores';
import { CLASES_DE_ESTILOS, CreacionRapida, MisPersonajes, razasRecomendadas } from '../src/client/pages/MisPersonajes';
import { ElegirHeroe } from '../src/client/components/ElegirHeroe';
import * as repo from '../src/server/game/repo';
import { levantar } from './ayuda';

const limpio = (h: string) => h.replace(/<!-- -->/g, '');

describe('creación rápida de personajes', () => {
  it('cada forma de jugar lleva a clases reales, y entre todas están las 13', () => {
    expect(new Set(CLASES_DE_ESTILOS)).toEqual(new Set(CLASES.map((c) => c.id)));
  });

  it('con cualquier raza y clase sale un personaje completo y válido', () => {
    for (const c of CLASES)
      for (const r of RAZAS) {
        const p = personajeCon({ clase: c.id, raza: r.id, nombre: 'Prueba' });
        expect(validarPersonaje(p), `${r.id} ${c.id}`).toEqual([]);
        expect(p.nombre).toBe('Prueba');
      }
    expect(personajeCon({}).nombre.length).toBeGreaterThan(1);
  });

  it('recomienda razas que suben la característica principal de la clase', () => {
    expect(razasRecomendadas('mago')).toContain('gnomo');
    expect(razasRecomendadas('barbaro')).toEqual(expect.arrayContaining(['semiorco']));
  });

  it('la página explica todo en palabras sencillas y empieza por la creación rápida', () => {
    const h = limpio(renderToString(<MisPersonajes />));
    // Sin personajes todavía, se entra directo a crear el primero.
    expect(h).toContain('¿Cómo te gustaría jugar?');
    expect(h).toContain('Pelear de frente');
    expect(h).toContain('No hay respuesta incorrecta');
    expect(limpio(renderToString(<CreacionRapida salir={() => {}} />))).toContain('1. Cómo juegas');
  });

  it('sin personajes guardados, invita a crear uno en vez de mostrar una lista vacía', () => {
    const h = limpio(renderToString(<ElegirHeroe valor={null} cambiar={() => {}} otraOpcion="Uno listo, al azar" />));
    expect(h).toContain('Créalo en 2 minutos');
  });
});

describe('jugar con un personaje propio', () => {
  const heroe = { ...personajeCon({ clase: 'guerrero', raza: 'enano', nombre: 'Thorga Yunque' }), xp: 99999, estado: undefined };

  it('al crear la partida o unirse, se juega con el personaje elegido (con la experiencia de su nivel, no la que traiga)', async () => {
    const srv = await levantar();
    try {
      const ana = new srv.Cliente();
      await ana.pedir('/api/acceso', { password: 'secreto' });
      const malo = await ana.pedir('/api/campanas', { nombre: 'X', jugador: 'Ana', pin: '1111', rapida: true, personaje: { ...heroe, clase: 'astronauta' } });
      expect(malo.status).toBe(400);
      expect(srv.db.prepare('SELECT COUNT(*) AS n FROM campaigns').get()).toEqual({ n: 0 });

      const { datos } = await ana.pedir('/api/campanas', { nombre: 'X', jugador: 'Ana', pin: '1111', rapida: true, personaje: heroe });
      const pjs = () => repo.listarPersonajes(srv.db, datos.id);
      expect(pjs()[0].personaje).toMatchObject({ nombre: 'Thorga Yunque', xp: 0 });

      const beto = new srv.Cliente();
      await beto.pedir('/api/acceso', { password: 'secreto' });
      await beto.pedir(`/api/campanas/${datos.id}/entrar`, { nombre: 'Beto', pin: '2222', invitacion: datos.invitacion, personaje: { ...heroe, nombre: 'Bruno' } });
      expect(pjs().map((p) => p.personaje.nombre)).toEqual(['Thorga Yunque', 'Bruno']);

      // Quien vuelve con su PIN se queda con su personaje de siempre.
      await beto.pedir(`/api/campanas/${datos.id}/entrar`, { nombre: 'Beto', pin: '2222', personaje: { ...heroe, nombre: 'Otro' } });
      expect(pjs().map((p) => p.personaje.nombre)).toEqual(['Thorga Yunque', 'Bruno']);

      // Sin elegir, en la partida rápida le toca uno listo.
      const caro = new srv.Cliente();
      await caro.pedir('/api/acceso', { password: 'secreto' });
      await caro.pedir(`/api/campanas/${datos.id}/entrar`, { nombre: 'Caro', pin: '3333', invitacion: datos.invitacion });
      expect(pregenerados.map((p) => p.personaje.nombre)).toContain(pjs()[2].personaje.nombre);
    } finally {
      await srv.cerrar();
    }
  });
});
