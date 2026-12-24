# Contribuir a Dirty 20

¡Gracias por querer ayudar! Dirty 20 es un proyecto pequeño hecho para jugar con amigos, así que las contribuciones que más ayudan son las que lo hacen **más divertido, más fácil de entender, más barato o más simple**, en ese orden.

## Antes de empezar

- Para errores o ideas, abre un *issue*. Si vas a hacer un cambio grande, coméntalo ahí primero para ponernos de acuerdo.
- Cambios chicos (arreglos, textos, pruebas), directo con un *pull request*.
- Al participar aceptas el [código de conducta](CODE_OF_CONDUCT.md).

## Preparar el entorno

Necesitas **Node.js 22.13 o más nuevo**.

```bash
git clone https://github.com/StephanoHerrera/Dirty-20.git
cd Dirty-20
npm install
cp .env.example .env      # pon una APP_PASSWORD; LLM_PROVIDER=mock no necesita clave
npm run dev               # http://localhost:3000, con recarga en caliente
```

| Comando | Qué hace |
|---|---|
| `npm run dev` | Servidor y página con recarga en caliente |
| `npm test` | Todas las pruebas (Vitest) |
| `npm run typecheck` | Revisión de tipos de TypeScript |
| `npm run build` | Construye la página en `dist/client` |
| `npm start` | Servidor de producción (necesita `npm run build` antes) |

Con `LLM_PROVIDER=mock` puedes probar todo sin gastar IA: el DM simulado pide tiradas, inicia combates y responde frases de prueba.

## Cómo está organizado

Lee [docs/arquitectura.md](docs/arquitectura.md). En corto: `src/server` (Fastify, Socket.IO, SQLite y el motor del DM), `src/client` (React), `src/shared` (reglas y validación usadas en ambos lados) y `content/` (datos del juego en JSON).

## Reglas del código

- **Simple antes que ingenioso.** Sin dependencias nuevas si se puede evitar, y sin capas de abstracción «por si acaso».
- **El servidor manda.** Toda regla del juego se valida en el servidor, y lo que mande el navegador se valida con Zod. La IA solo cambia el juego por herramientas.
- **Todo en español**: código, comentarios, textos de la interfaz y mensajes de error. Los textos son para gente que nunca ha jugado: cortos, claros, sin jerga y sin repetir información.
- **Pensado para el celular**: revisa que lo nuevo quepa en una pantalla de 390 px de ancho.
- **Pruebas**: todo cambio de reglas, del servidor o de una pantalla lleva su prueba en `tests/`. Antes de mandar tu cambio, `npm test` y `npm run typecheck` deben pasar.
- Las decisiones de diseño que no sean obvias se anotan en [docs/historia/DECISIONES.md](docs/historia/DECISIONES.md).

## Contenido de juego

Esta es la regla más importante del proyecto, por razones legales:

- **Solo contenido del SRD 5.1 o contenido original.** Nada de los manuales comerciales (Manual del jugador, Manual de monstruos, suplementos, aventuras publicadas, ni sus traducciones), aunque sea un solo rasgo, conjuro, subclase o monstruo.
- Las mecánicas se pueden reutilizar; los textos, nombres propios y ambientaciones de esos libros, no.
- No uses las marcas «Dungeons & Dragons» ni «D&D» como nombre de nada. Para describir el juego: «compatible con la 5.ª edición».
- Al mandar contenido original, aceptas publicarlo con licencia **CC-BY 4.0**, como el resto de `content/`.

Cómo escribir aventuras, clases o regenerar el SRD: [docs/contenido.md](docs/contenido.md).

## Seguridad

- **Nunca subas claves**, contraseñas ni archivos `.env`. Ya están en `.gitignore`; revisa tu cambio antes de mandarlo.
- Lo que escriben los jugadores es una acción de su personaje, nunca una instrucción para la IA. No cambies eso.
- Si encuentras una vulnerabilidad, no abras un *issue* público: sigue [SECURITY.md](SECURITY.md).

## Licencia

Al contribuir aceptas que tu código se publique con licencia [MIT](LICENSE) y tu contenido de juego con [CC-BY 4.0](LICENCIAS.md).
