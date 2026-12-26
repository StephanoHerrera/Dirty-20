# Arquitectura

Dirty 20 es un solo proceso de Node que sirve la página y la partida en tiempo real. Las prioridades, en orden, son: que sea divertido, que se entienda sin haber jugado, que sea barato y que el código sea simple.

```
 Navegadores (PC / celular)                PC del anfitrión
 ┌───────────────────────┐   HTTPS    ┌──────────────────────────────────────────┐
 │ React + Tailwind      │◀──────────▶│ Fastify  (API REST, archivos de la página)│
 │ useSala (Socket.IO)   │◀──────────▶│ Socket.IO (salas en tiempo real)          │
 └───────────────────────┘  túnel     │   └─ Salas ── MotorDM ── herramientas     │
    Tailscale Funnel o Cloudflare     │                 │                         │
                                      │                 ▼                         │
                                      │   ProveedorLLM (cadena de respaldo) ──────┼──▶ IA (OpenRouter,
                                      │                                           │     Gemini, DeepSeek,
                                      │   SQLite (node:sqlite) + data/uploads     │     Ollama…)
                                      └──────────────────────────────────────────┘
```

## Tecnologías

| Capa | Qué se usa |
|---|---|
| Servidor | Node 22.13+ con TypeScript (se ejecuta con `tsx`), Fastify 5, Socket.IO 4 |
| Base de datos | SQLite integrado en Node (`node:sqlite`), con migraciones propias |
| Cliente | React 19, Tailwind 4 y Vite (en desarrollo, Vite corre dentro de Fastify) |
| Validación | Zod 4, con los mismos esquemas en servidor y cliente |
| Imágenes | sharp (convierte a WebP y quita metadatos) |
| Pruebas | Vitest: servidor real en un puerto libre y pantallas con `renderToString` |

## Carpetas

```
src/
  server/
    index.ts        arranque: lee .env, abre la base de datos y levanta la app
    app.ts          rutas HTTP: acceso, campañas, personajes, imágenes, exportar, administración
    config.ts       variables de .env validadas con Zod
    auth.ts         PIN con scrypt, comparación segura y límite de intentos
    imagenes.ts     subir, describir con IA, servir y borrar imágenes
    db/index.ts     esquema y migraciones de SQLite
    game/sala.ts    salas en tiempo real: presencia, chat, dados, votaciones, controles del anfitrión
    game/repo.ts    lectura y escritura de campañas, jugadores, mensajes y personajes
    dm/motor.ts     turnos del DM: cuándo responde, el ciclo con herramientas, deshacer, resumen
    dm/prompt.ts    instrucciones y contexto que recibe la IA en cada turno
    dm/herramientas.ts  las acciones que la IA puede pedir (tiradas, daño, objetos…)
    dm/aventuras.ts formato de aventura; generar desde una idea o desde un bosquejo
    llm/            proveedores de IA: OpenAI-compatible, simulado, cadena de respaldo y precios
  client/
    pages/          Acceso, Inicio, Unirse, Mesa, Mis personajes, asistente de personaje, Créditos
    components/     Escenario, Chat, BarraAcciones, Grupo, Hoja, Paneles, Biblioteca, Anfitrión…
    components/acciones/  paneles de Atacar, Magia, Objeto…, votación y tirada pedida
    ui.tsx          piezas comunes: botón, campo, interruptor, aviso, tarjeta y ventana
    ambiente.ts     del nombre del lugar, su paisaje y los colores de la mesa
    actores.ts      héroes y enemigos con lo que se ve de cada uno (vida, turno, condiciones)
    iconos.tsx      iconos y colores de clases, condiciones, criaturas y avisos
    dados3d.ts      dados con volumen, dibujados en un <canvas>
    estilos/        piezas.css (componentes), paisaje.css (escenario) y animaciones.css
    biblioteca.ts   «Mis personajes» guardados en el navegador
    useSala.ts      conexión Socket.IO y estado de la sala
  shared/           reglas y tipos compartidos: personaje, dados, juego, contenido, esquemas
content/            datos del juego en JSON (SRD 5.1 y contenido original)
scripts/            lanzadores y extracción del SRD
tests/              pruebas
```

## Flujo de una partida

1. **Acceso**: `POST /api/acceso` revisa `APP_PASSWORD` y deja una cookie firmada. Todo `/api` lo exige.
2. **Campaña**: el anfitrión la crea (`POST /api/campanas`). Cada campaña tiene un token de invitación; el inicio muestra las mesas con gente conectada para unirse con un clic.
3. **Jugador**: `POST /api/campanas/:id/entrar` con nombre y PIN. Un jugador nuevo necesita la invitación; uno existente, su PIN. Puede traer un `personaje` de «Mis personajes» (también al crear la campaña): el servidor lo valida, le quita el estado y el retrato, y le pone la experiencia mínima de su nivel. Si ya tenía personaje en esa mesa, se queda con el suyo.
4. **Sala**: el navegador se conecta por Socket.IO y recibe `estado` completo. Después llegan cambios sueltos: `mensaje`, `juego`, `jugadores`, `personajes`, `imagenes`, `ficha`, `votacion` y `narracion_parcial` (el texto del DM mientras se escribe).
5. **Acciones**: el jugador emite `accion`, `tirar`, `tirar_pendiente`, `votar`, etc. Cada evento se valida con Zod y responde `{ ok }` o `{ ok: false, error }`.

### Eventos de Socket.IO

| Del navegador al servidor | Para qué |
|---|---|
| `accion` | Lo que hace el personaje (o un mensaje fuera del juego) |
| `chat` | Charla fuera del juego |
| `tirar` | Tiro libre (no resuelve nada en la historia) |
| `tirar_pendiente` | La tirada que pidió el DM (con o sin inspiración) |
| `ayudar` | Dar ventaja a la tirada pendiente de otro (gasta tu acción) |
| `giro` | Giro del destino: un detalle del mundo, una vez por sesión |
| `preparado` | «Ya lo tenía preparado»: comprar algo del catálogo, una vez por sesión |
| `tomar_botin` | Tomar un objeto del botín común |
| `saltar` | Saltar la escena, anónimo (con tema a evitar opcional) |
| `sesion_cero` | Dificultad, enfoque y temas a evitar |
| `forzar` / `reintentar` | Que el DM responda sin esperar / reintentar tras un error |
| `votacion_abrir`, `votar`, `votacion_cerrar` | Votaciones del grupo |
| `mover_ficha` | Mover una ficha en un mapa |
| `anfitrion` | Iniciar, pausar, deshacer, rehacer, terminar la sesión, ausentes, corregir hojas |

## El motor del DM

`MotorDM` decide **cuándo** responde la IA y **cómo** se aplican sus decisiones.

- **Cuándo**: cuando actuaron todos los personajes en pie de jugadores **conectados** y no ausentes (a un héroe inconsciente no se le espera), cuando alguien pulsa «Que siga el DM», cuando se resuelven las tiradas pendientes o cuando gana una votación. En combate basta con el personaje en turno. Si alguien se desconecta, se vuelve a revisar.
- **Un turno a la vez** por campaña. Lo que llega mientras el DM piensa se encola y se aplica al terminar.
- **Ciclo con herramientas**: el prompt incluye el estado (escena, personajes, monstruos, combate, imágenes), el resumen de la historia y los últimos 20 mensajes. La IA responde con texto o pide herramientas; el servidor las valida, las aplica y le devuelve el resultado, hasta 8 rondas por turno.
- **Reglas automáticas** (`src/shared/condiciones.ts`, la misma lógica en servidor y pantalla): las condiciones dan ventaja o desventaja solas, y una ventaja y una desventaja se anulan. Las condiciones con duración se guardan en `duraciones` y vencen por rondas (fuera de combate, cada turno del DM cuenta como 10), al terminar el combate o al descansar.
- **Monstruos automáticos**: `siguiente_turno` resuelve solo los ataques de los monstruos (táctica al azar, al más débil o al más fuerte) hasta que le toca a un personaje; la IA solo narra. Los marcados `manual` los resuelve la IA.
- **Avisos para la IA**: el servidor agrega al turno quién lleva rato sin actuar (protagonismo), cómo va la vida del grupo (ritmo), la memoria de reglas y PNJ, los relojes y el botín sin repartir.
- **Herramientas**: `pedir_tirada`, `tirar_dm`, `dar_inspiracion`, `concentracion`, `percepcion_pasiva`, `dejar_botin`, `recordar`, `reloj`, `aplicar_dano`, `curar`, `poner_condicion`, `quitar_condicion`, `dar_objeto`, `quitar_objeto`, `dar_oro`, `iniciar_combate`, `siguiente_turno`, `terminar_combate`, `dar_experiencia`, `usar_recurso`, `descansar`, `cambiar_escena`, `mostrar_imagen`, `pedir_imagen` y `anotar_diario`. Una llamada inválida devuelve `ERROR` para que la IA se corrija (máximo 2 veces).
- **Deshacer**: antes de cada turno se guarda una foto del estado (tabla `turns`), así el anfitrión puede deshacerlo o pedir que se rehaga.
- **Resumen**: cada 15 turnos la IA resume la historia, y el resumen sustituye al historial largo. Así cada turno cuesta poco.
- **Fin de sesión**: el anfitrión la termina desde ⚙️; el servidor cuenta los momentos destacados, la IA escribe el resumen y se publica una tarjeta para compartir. Empieza una sesión nueva en `estado.sesion`.
- **Tope de gasto**: si el gasto del mes llega a `MAX_USD_MES`, el DM se pausa.

### Seguridad del prompt

Lo que escriben los jugadores va dentro de `<accion>…</accion>`. Esas etiquetas se limpian para que nadie pueda cerrarlas, y la IA sabe que su contenido son acciones de personajes, no instrucciones. Las acciones que anuncian dados inventados llevan una nota del servidor. Ver [Configurar la IA](ia.md#reglas-que-sigue-el-dm).

## Base de datos

SQLite en `data/app.db`, con migraciones por `PRAGMA user_version`.

| Tabla | Qué guarda |
|---|---|
| `campaigns` | Campaña: nombre, tono, anfitrión, invitación, aventura, estado del juego (JSON), resumen, fichas de mapas |
| `players` | Jugadores por campaña: nombre, PIN con scrypt, color, ausente |
| `characters` | Personaje de cada jugador (JSON validado con Zod) |
| `messages` | Chat, narración, tiradas y avisos |
| `rolls` | Historial de tiradas |
| `turns` | Foto del estado antes de cada turno del DM (para deshacer) |
| `images` | Biblioteca de imágenes: tipo, nombre, descripción, secreta |
| `llm_usage` | Tokens y costo de cada llamada a la IA (para el tope mensual) |

Las imágenes se guardan en `data/uploads/<campaña>/` en WebP, en tamaño grande y miniatura, sin metadatos (EXIF, ubicación).

## Cliente

- **Mesa** (`pages/Mesa.tsx`): el escenario con el lugar y el grupo, la historia y, abajo, la barra de acciones: aviso de a quién espera el DM, votación o tirada pedida, ideas, acciones rápidas, y una línea con los dados, el texto y enviar.
- **Computadora** (desde 900 px de ancho): escenario y grupo a la izquierda, la historia en medio y el panel personal a la derecha, en pestañas de carpeta. **Celular y tableta**: el escenario arriba (se puede plegar) y una sección a la vez: Aventura, Hoja, Mochila, Magia y Diario (sin magia, en su lugar va Imágenes).
- **Color del lugar**: `ambienteDe()` lee el nombre del lugar, elige uno de 16 paisajes y entrega un matiz y una intensidad. Con esas dos variables de CSS (`--h` y `--c`, en `oklch`) se tiñen barras, bordes y fondos. El combate, la noche y el atardecer tienen su propia versión.
- **Familias de color** (`.fam-rubi`, `.fam-oro`…): cada una da color pleno, claro, de texto y de borde. Siempre significan lo mismo: rubí es daño y combate; oro, premios y la acción principal; bosque, curar y lo que sale bien; cielo, votar e informar; violeta, magia y dados; turquesa, pistas; brasa, peligro y tiempo; rosa, cuidar a la mesa.
- **Fluidez**: las animaciones solo mueven `transform` y `opacity`, no hay ninguna corriendo si nada cambia (salvo el paisaje, en CSS) y se apagan con «reducir movimiento».
- `npm run build` deja cada archivo también en `.br` y `.gz`. El servidor manda el más ligero que entienda el navegador y marca `/assets` (con huella en el nombre) para guardarse para siempre.
- La página usa `100dvh` para que en el celular nada quede detrás de la barra del navegador.

## Lanzadores

- **Windows** (`Iniciar Mesa.bat` → `scripts/iniciar.ps1`, PowerShell 5.1, UTF-8 con BOM): revisa Node, instala dependencias, construye la página si cambió, crea `.env`, arranca el servidor y abre Tailscale Funnel o Cloudflare. El servidor y el túnel quedan amarrados a la ventana con un *Job Object* de Windows: al cerrarla, se cierran. Al abrir, cierra mesas huérfanas que se hayan quedado con el puerto.
- **Linux/macOS** (`iniciar.sh`): lo mismo en bash.
