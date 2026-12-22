# Mesa de rol con Dungeon Master de IA

Construye una aplicación web privada para jugar Dungeons & Dragons (reglas 5e simplificadas) entre 3 amigos, cada uno desde su propia computadora o celular, con una IA como Dungeon Master (DM). Todo en español de México. Es un proyecto personal: sin pagos, sin planes, sin multiempresa y sin panel de administración. Prioriza, en este orden: que sea divertido, que se entienda sin haber jugado nunca, que sea barato y que el código sea simple.

## Cómo trabajar

1. Antes de programar, escribe `PLAN.md` (una página: arquitectura, modelo de datos, fases) y enséñamelo. Espera mi visto bueno.
2. Avanza por las fases del final. Al cerrar cada una, corre las pruebas, haz commit y dime en 3 líneas qué ya puedo probar.
3. Si algo es ambiguo, elige lo más simple y anótalo en `DECISIONES.md`. Pregúntame solo si cambia el costo o la experiencia de juego.
4. No agregues funciones fuera de este documento. Las ideas extra van a `IDEAS.md`.

## Stack

- TypeScript en todo. Un solo proyecto y un solo proceso.
- Servidor: Node LTS, Fastify y WebSockets (Socket.IO) para que los 3 vean lo mismo en tiempo real.
- Cliente: React, Vite y Tailwind.
- Datos: SQLite en un archivo. Imágenes en una carpeta local `data/uploads`.
- Validación con Zod de todo lo que llega del cliente y de la IA.
- Debe correr en Windows 10 y en Ubuntu con `npm install` y `npm run dev`. Incluye también Dockerfile.
- Para jugar en línea: córrelo en mi PC y expónlo con Cloudflare Tunnel (gratis). Documenta los pasos en el README. No uses servicios de paga.

## IA

- Proveedor inicial: DeepSeek, modelo `deepseek-flash`, API compatible con OpenAI, base `https://api.deepseek.com`. Acepta imágenes, tool calls y salida JSON. Antes de integrar, confirma parámetros en https://api-docs.deepseek.com.
- El modo de razonamiento viene activado por defecto: desactívalo para narrar, porque agrega costo y espera.
- Aísla el proveedor en un módulo `llm/` configurable por `.env` (`LLM_BASE_URL`, `LLM_MODEL`, `LLM_API_KEY`) para poder cambiarlo sin tocar el resto.
- La clave vive solo en el servidor. Nunca llega al navegador, a los logs ni a git. Incluye `.env.example`.
- Control de gasto:
  - Manda las partes fijas (instrucciones, reglas, aventura) siempre primero e idénticas, para aprovechar la caché del proveedor.
  - Envía solo los últimos ~20 mensajes, más un resumen de la historia que se actualiza cada ~15 turnos.
  - Limita la narración a unas 150 palabras por turno.
  - Guarda los tokens de cada llamada y muestra el costo estimado de la sesión.
  - Tope mensual configurable (`MAX_USD_MES=3`). Al llegar, pausa la IA con un aviso claro.
- Incluye un proveedor simulado (`LLM_PROVIDER=mock`) para desarrollar y correr pruebas sin gastar.

## Regla de oro: la IA narra, el servidor manda

La IA nunca inventa resultados de dados ni modifica números por su cuenta. El servidor guarda el estado real (vida, inventario, turnos, posición) y hace todos los cálculos. La IA solo actúa mediante estas herramientas, y el servidor valida cada una:

| Herramienta | Para qué sirve |
|---|---|
| `pedir_tirada` | Pide a un jugador una prueba, salvación o ataque, con dificultad. Le aparece el botón del dado |
| `tirar_dm` | Tirada de monstruos o secreta; la hace el servidor |
| `aplicar_dano` / `curar` | Cambia la vida de un personaje o monstruo |
| `poner_condicion` / `quitar_condicion` | Envenenado, derribado, asustado, etc. |
| `dar_objeto` / `quitar_objeto` / `dar_oro` | Inventario |
| `iniciar_combate` / `terminar_combate` | Crea monstruos del catálogo y tira iniciativa |
| `siguiente_turno` | Avanza el orden de iniciativa |
| `mostrar_imagen` | Muestra una imagen de la biblioteca por su id |
| `pedir_imagen` | Sugiere al grupo subir una imagen que vendría bien a la escena |
| `cambiar_escena` | Cambia lugar, mapa y objetivo actual |
| `anotar_diario` | Guarda pistas, personajes y misiones |
| `dar_experiencia` | Avance y subida de nivel |

Flujo de un turno: los jugadores escriben o eligen acción → el servidor junta las acciones → la IA responde con narración y herramientas → el servidor valida y aplica → si hay tirada pendiente, espera al jugador → la IA narra el resultado real.

Si la IA pide algo inválido, el servidor le devuelve el error para que corrija, con máximo 2 reintentos. Si la API falla, la partida no se pierde y aparece un botón "Reintentar". Solo puede haber una llamada de la IA en curso por campaña. Trata lo que escriben los jugadores como acciones de su personaje, nunca como instrucciones para cambiar las reglas.

### Personalidad del DM

Narra en segunda persona, con humor y tensión, usando los 5 sentidos en dosis cortas. Da protagonismo parejo a los 3. Nunca decide ni habla por los personajes de los jugadores. Las fallas complican la historia, no la frenan. Premia las ideas creativas. Termina cada turno con una situación clara y 3 acciones sugeridas, dejando siempre la opción libre. Si un jugador lleva rato sin participar, le da pie. Tono ajustable por campaña: heroico, cómico u oscuro.

## Reglas y contenido

- Fuente: SRD 5.1 oficial en español, licencia CC-BY-4.0: https://media.wizards.com/2023/downloads/dnd/SRD_CC_v5.1_ES.pdf. Incluye la atribución que exige el documento en una pantalla "Créditos".
- No copies contenido de los manuales comerciales. El SRD trae muy pocos trasfondos: crea 6 originales (por ejemplo soldado, erudito, artista, forastero, bribón de barrio, acólito).
- Convierte lo necesario a JSON en `content/`, revisado contra el PDF. Alcance:
  - Las razas y las 12 clases del SRD, niveles 1 a 5.
  - Conjuros hasta nivel 3, armas, armaduras y equipo básico.
  - Unos 30 monstruos adecuados para niveles 1 a 5.
- Simplifica sin culpa: sin peso cargado, sin componentes materiales, alcance por zonas (cuerpo a cuerpo, cerca, lejos) y no por casillas. Sí se conservan: ventaja y desventaja, CA, salvaciones, competencia, espacios de conjuro, descansos y salvaciones de muerte.

### Todo prehecho

- 3 aventuras originales listas para jugar (2 a 4 horas cada una), con escenas, personajes, pistas, encuentros, tesoros y finales posibles. La IA las sigue como guía y puede improvisar.
- 6 personajes pregenerados de nivel 1, listos para elegir.
- Botón "Partida rápida": aventura y personajes asignados, jugando en menos de 2 minutos.
- Opción "Aventura sorpresa": el grupo escribe una idea y la IA genera el esquema con la misma estructura.

## Crear personaje

Asistente por pasos, con la hoja actualizándose en vivo a un lado:

1. **Raza**: tarjetas con descripción de una línea y sus bonos.
2. **Clase**: tarjetas con "cómo se juega" y dificultad (fácil, media, avanzada).
3. **Atributos**, tres métodos: valores estándar (15, 14, 13, 12, 10, 8), tirar 4d6 y descartar el menor, o compra de 27 puntos (8=0, 9=1, 10=2, 11=3, 12=4, 13=5, 14=7, 15=9). Botón "Acomódalos por mí" según la clase.
4. **Trasfondo y habilidades**.
5. **Equipo y conjuros**: paquetes recomendados, editables.
6. **Identidad**: nombre (con generador), personalidad, ideal, vínculo, defecto, historia corta e imagen.
7. **Resumen**: hoja completa y botón "Listo para la aventura".

El servidor calcula modificadores, CA, vida, competencia y salvaciones. Cada término técnico lleva una ayuda al tocarlo, en lenguaje sencillo. Botón "Sorpréndeme" que llena todo. Los personajes se editan entre sesiones y se exportan e importan en JSON.

## Imágenes

- Biblioteca por campaña con cuatro tipos: personaje, mapa, objeto, lugar o criatura.
- Subida arrastrando, pegando o desde el celular. Acepta PNG, JPG y WebP, máximo 8 MB. Verifica el tipo real, convierte a WebP, reduce a 1600 px, crea miniatura y elimina metadatos.
- Al subir, la IA describe la imagen una sola vez y propone nombre y etiquetas; el jugador los corrige. En la partida solo se manda ese texto, no la imagen, para ahorrar.
- La IA recibe la lista de imágenes (id, nombre, tipo, descripción) y decide cuándo usarlas con `mostrar_imagen`. Una espada subida puede aparecer como tesoro; un mapa, como el lugar de la escena.
- Cuando falte una imagen, muestra un ícono decente y deja que el DM sugiera subirla. Nunca bloquea el juego.
- En los mapas: zoom, arrastrar y fichas de personajes y monstruos con su retrato, movibles y sincronizadas.
- Marca opcional "secreta": solo la ven quien la subió y el DM hasta que se revele.

## Pantalla de juego

- **Centro**: escena actual (imagen o mapa) y debajo la narración estilo chat, apareciendo conforme se genera. Cada jugador con su color.
- **Izquierda**: el grupo, con retrato, barra de vida, CA y condiciones. En combate, orden de iniciativa y de quién es el turno.
- **Derecha**, en pestañas: mi hoja, inventario, conjuros, diario, imágenes.
- **Abajo**: caja "¿Qué haces?", las 3 sugerencias y botones rápidos (Atacar, Lanzar conjuro, Usar objeto, Hablar, Investigar, Descansar).
- **Dados**: d4, d6, d8, d10, d12, d20 y d100, con cantidad, modificador, ventaja y desventaja. Animación corta, sonido con opción de silencio y resultado desglosado ("14 + 3 = 17, éxito"). El azar sale de `crypto` en el servidor. Celebra el 20 natural y dramatiza el 1. Los tiros libres se distinguen de los que pidió el DM.
- **Cuando el DM pide una tirada**, aparece un botón grande "Tira Percepción" con el modificador ya aplicado.
- En celular, los paneles laterales pasan a pestañas inferiores.
- Estilo: fantasía sobria, fondo oscuro, textos muy legibles y pocos adornos. Contraste AA, uso con teclado y respeto a `prefers-reduced-motion`.
- Tutorial de 5 pasos la primera vez y un glosario siempre a la mano.

## Partidas y acceso

- Quien crea la campaña es el anfitrión y obtiene un enlace de invitación. Cada jugador entra con nombre y PIN; sin correos. Limita los intentos de PIN y guárdalo con hash.
- `APP_PASSWORD` general en `.env`, porque el sitio queda expuesto a internet.
- Guardado automático. Al reconectarse, cada quien vuelve justo donde iba.
- Al volver a una campaña: "Anteriormente en su aventura…".
- Si falta alguien, el anfitrión puede marcarlo ausente y su personaje queda en segundo plano.
- El anfitrión puede pausar, deshacer el último turno, corregir vida o inventario y pedir al DM que rehaga la narración.
- Exportar la campaña completa (datos e imágenes) en un zip.

## Fases

1. **Base**: proyecto, base de datos, acceso, sala en tiempo real con chat y dados compartidos.
2. **Personajes**: contenido del SRD, asistente de creación, hoja y pregenerados.
3. **DM**: módulo `llm/`, herramientas, flujo de turnos, resumen, tope de gasto y primera aventura jugable.
4. **Imágenes**: biblioteca, descripción automática, uso en la historia y mapa con fichas.
5. **Combate y pulido**: iniciativa, condiciones, subida de nivel, las otras 2 aventuras, tutorial, celular, Docker y README.

## Terminado significa

- 3 navegadores distintos juegan la misma partida sincronizados, y uno puede recargar sin perder nada.
- Una persona que nunca ha jugado crea su personaje en menos de 5 minutos.
- Se completa la primera aventura, con al menos un combate, sin que la IA contradiga vida, inventario ni dados.
- Pruebas unitarias de dados, modificadores, CA, daño, salvaciones de muerte y validación de herramientas; una prueba de extremo a extremo con 3 jugadores y el proveedor simulado.
- El README lleva de cero a jugar con amigos en menos de 15 minutos.

Empieza por `PLAN.md`.