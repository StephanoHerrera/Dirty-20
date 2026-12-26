# Licencias y créditos

Dirty 20 tiene dos partes con licencias distintas: el **código** y el **contenido de juego**.

| Parte | Dónde está | Licencia |
|---|---|---|
| Código (servidor, cliente, scripts y pruebas) | `src/`, `scripts/`, `tests/` y archivos de configuración | [MIT](LICENSE) |
| Contenido derivado del SRD 5.1 (reglas, razas, clases, conjuros, monstruos, equipo) | `content/` | [CC-BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.es) (obligatorio por el SRD) |
| Contenido original de Dirty 20 (aventuras, trasfondos, personajes listos, clase Inventor, glosario y nombres) | `content/` | [CC-BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.es) |

## Atribución del SRD 5.1

Esta obra incluye materiales extraídos del Documento de referencia del sistema 5.1 ("SRD 5.1") de Wizards of the Coast LLC, que está disponible en <https://dnd.wizards.com/es/resources/systems-reference-document>. El SRD 5.1 tiene la licencia Creative Commons Atribución/Reconocimiento 4.0 Licencia Pública Internacional, que está disponible en <https://creativecommons.org/licenses/by/4.0/legalcode.es>.

**Cambios respecto al SRD**: las reglas se simplificaron (distancias por zonas, sin peso cargado ni componentes materiales, niveles 1 a 5, una subclase por clase) y los textos de razas, clases y rasgos se resumieron en lenguaje sencillo. Los conjuros y monstruos conservan los textos y números del SRD en español.

La misma atribución aparece dentro de la app, en la página **Créditos** (`/creditos`).

## Si usas el contenido de Dirty 20

Puedes copiar, modificar y publicar el contenido de `content/`, incluso con fines comerciales, siempre que:

1. Incluyas la atribución del SRD 5.1 de arriba (para lo que viene del SRD).
2. Des crédito a Dirty 20 por el contenido original, por ejemplo: «Aventuras y personajes de Dirty 20 (https://github.com/StephanoHerrera/Dirty-20), CC-BY 4.0».
3. Indiques si hiciste cambios.

## Marcas

Dirty 20 es un proyecto independiente. **No está afiliado, respaldado ni patrocinado por Wizards of the Coast.** Dungeons & Dragons, D&D y sus logotipos son marcas registradas de Wizards of the Coast LLC. La licencia CC-BY del SRD no da permiso de usar esas marcas, así que el proyecto no las usa como nombre ni como logotipo: solo se describe como compatible con la 5.ª edición.

## Contenido que no se incluye

Para respetar los derechos de autor, el proyecto **no copia nada de los manuales comerciales** (Manual del jugador, Guía del Dungeon Master, Manual de monstruos, suplementos ni aventuras publicadas). Por eso:

- Solo hay una subclase por clase: la que trae el SRD.
- Los trasfondos son originales (el SRD solo trae el acólito).
- La clase **Inventor** es un diseño propio; no es el artificiero de los manuales.
- Los monstruos son solo los del SRD.

Las contribuciones de contenido deben seguir esta misma regla: ver [CONTRIBUTING.md](CONTRIBUTING.md#contenido-de-juego).

## Imágenes y textos de los jugadores

Las imágenes que suben los jugadores y lo que escriben en el chat son de quien los crea, que es responsable de tener derecho a usarlos. Dirty 20 solo los guarda en la PC del anfitrión.

## Dependencias

Las bibliotecas de terceros (Fastify, Socket.IO, React, Tailwind, Zod, sharp y otras, ver `package.json`) se instalan con `npm` y conservan sus propias licencias, casi todas MIT o Apache-2.0. `sharp` usa libvips (LGPL-3.0), que se descarga como biblioteca dinámica al instalar y no se distribuye con este repositorio.

Las letras **Texturina**, **Alegreya** y **Nunito** (paquetes `@fontsource-variable/…`) tienen licencia [SIL Open Font License 1.1](https://openfontlicense.org), y los iconos son de [Lucide](https://lucide.dev), con licencia ISC. Se incluyen en la página que se construye, así que no se descargan de internet al jugar.

Los paisajes, los dados y el logotipo están dibujados en código para este proyecto (`src/client/components/Paisaje.tsx`, `src/client/dados3d.ts`) y tienen la misma licencia MIT que el resto.
