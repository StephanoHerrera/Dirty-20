import { it, expect } from 'vitest';
import { notaDado } from '../src/server/dm/prompt';
it('el DM recibe una nota cuando un jugador anuncia un dado que la mesa no tiró', () => {
  const si = ['Tiré un 20 perfecto con bonificación', 'saqué 18 en sigilo', 'le pego, crítico automático', 'ataco con +10 de bonificación', 'me salió un 20', 'Natural 20!', 'tiro 2d6 de daño', 'Saqué un 20 natural'];
  const no = ['Ataco al goblin con mi espada', 'Hablo con la alcaldesa sobre las 3 monedas', 'Investigo el molino', 'Visitar la taberna La Espiga Feliz', 'Le digo que tengo 20 años', 'Tiro la puerta abajo', 'Le lanzo el tirachinas'];
  for (const s of si) expect(notaDado(s), s).not.toBe('');
  for (const s of no) expect(notaDado(s), s).toBe('');
});
