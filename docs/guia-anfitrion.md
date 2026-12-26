# Guía del anfitrión

El anfitrión es quien monta la mesa en su PC. Los demás jugadores solo necesitan un navegador.

## Qué necesitas

- Una PC con Windows, Linux o macOS que se quede prendida mientras juegan. No necesita ser potente: el trabajo pesado lo hace la IA en internet.
- **Node.js 22.13 o más nuevo**. En Windows el lanzador te ofrece instalarlo.
- Una IA que haga de narrador: puede ser gratis, ver [Configurar la IA](ia.md). Para probar, el **DM simulado** no necesita nada.

## Instalar y abrir la mesa (Windows)

1. Descarga el proyecto: en GitHub, botón verde **Code → Download ZIP**, y descomprímelo. También sirve `git clone https://github.com/StephanoHerrera/Dirty-20.git`.
2. Haz doble clic en **`Iniciar Mesa.bat`**. La primera vez el lanzador:
   - revisa que tengas Node.js, y si no, te ofrece instalarlo;
   - instala lo necesario (tarda unos minutos, solo esa vez);
   - te pide una **contraseña** para la mesa y **quién hará de DM**;
   - te ofrece un acceso directo **«Dirty 20»** en el escritorio.
3. Se abre el navegador en `http://localhost:3000`. Entra con tu contraseña y pulsa **Partida rápida** (aventura y personajes ya asignados) o **Nueva campaña**.
4. Comparte el enlace con tus amigos (ver abajo). Ellos abren el enlace, escriben la contraseña, tocan **Unirme** en tu mesa y eligen un nombre y un PIN.
5. Cuando estén todos, pulsa **Empezar la aventura**.

**Para cerrar la mesa**, cierra la ventana del lanzador: el servidor y el enlace de internet se cierran con ella. Todo queda guardado; la próxima vez, doble clic otra vez y siguen donde iban.

### Linux y macOS

```bash
./iniciar.sh            # pregunta si abrir la mesa por internet
./iniciar.sh --tunel    # la abre sin preguntar
```

### Opciones del lanzador de Windows

`scripts\iniciar.ps1` acepta `-Puerto 3000`, `-SinNavegador`, `-SinTunel`, `-Tunel`, `-NoPreguntar` y `-ArchivoEnv ruta`.

## Jugar por internet

Tus amigos **no instalan nada**: abren un enlace `https://…` en su navegador. El lanzador lo consigue de una de dos formas.

### 1. Tailscale Funnel: enlace fijo (recomendado)

Si tienes [Tailscale](https://tailscale.com) instalado y con sesión iniciada, el lanzador lo usa primero. El enlace se ve como `https://tu-pc.tu-red.ts.net` y **siempre es el mismo**.

- La primera vez, Tailscale pide activar Funnel en tu cuenta: el lanzador abre la página, pulsas **Enable** y regresas. Solo se hace una vez.
- El lanzador guarda la dirección en `.env` como `URL_PUBLICA`. Desde entonces, el botón de invitar de la mesa usa esa dirección y Funnel se abre sin preguntar.
- Tus amigos **no** necesitan Tailscale ni cuenta.
- A mano: `tailscale funnel 3000` (se cierra con Ctrl+C).

### 2. Túnel rápido de Cloudflare

Sin Tailscale, el lanzador ofrece instalar `cloudflared`. El enlace (`https://…trycloudflare.com`) **cambia cada vez** que abres la mesa. A mano:

```bash
cloudflared tunnel --url http://localhost:3000
```

### En la misma casa

Si están en la misma red Wi-Fi no hace falta túnel: el lanzador muestra una dirección tipo `http://192.168.0.10:3000`. La primera vez, Windows puede preguntar si Node puede usar la red: acepta en «redes privadas».

## Cómo entran tus amigos

Mándales algo así por chat:

> 🎲 ¡Hoy jugamos! Entra aquí: https://tu-pc.tu-red.ts.net
> Contraseña: la-de-tu-mesa
> Toca «Unirme» en mi mesa, escribe tu nombre y un PIN de 4 números.

- Primero entra tú a tu mesa: el inicio solo muestra **«Mesas en juego»** cuando hay alguien conectado.
- El **PIN** sirve para volver a entrar con el mismo personaje desde otro dispositivo.
- Si alguien toca «Crear y jugar» en vez de «Unirme», crea una partida aparte. Puedes borrarla después.

## Durante la partida

- **Menú del anfitrión** (en la computadora, el botón dorado **Anfitrión**; en el celular, dentro del menú **☰**): pausar, deshacer el último turno del DM, pedirle que lo narre distinto, terminar la sesión, cambiar los acuerdos de la mesa, marcar jugadores ausentes (el DM no los espera), corregir hojas y descargar la campaña.
- El DM espera a que actúen todos los que están conectados y con su héroe en pie. Cualquiera puede tocar **Que siga el DM** para no esperar.
- **Más → Votar**: cualquiera abre una votación; lo que gana se manda al DM como la acción de todo el grupo.
- **Imágenes**: cualquiera sube una y la muestra a todos o la pone de fondo. En la computadora es una pestaña de la derecha; en el celular, está en el menú **☰**. Si nadie muestra nada, se ve el paisaje del lugar.

## Configuración (`.env`)

El lanzador crea el archivo `.env` la primera vez; lo puedes editar con el Bloc de notas. Después de cambiarlo, cierra la mesa y vuelve a abrirla.

| Variable | Para qué | Valor por defecto |
|---|---|---|
| `APP_PASSWORD` | Contraseña que pide la página a todos. **Obligatoria.** | — |
| `PORT` | Puerto de la mesa | `3000` |
| `MAX_JUGADORES` | Jugadores por campaña (1 a 20) | `8` |
| `DATA_DIR` | Carpeta de partidas e imágenes | `data` |
| `URL_PUBLICA` | Enlace fijo para invitar (lo pone el lanzador con Funnel) | — |
| `MAX_USD_MES` | Tope de gasto de IA al mes, en dólares | `3` |
| `LLM_*` | Qué IA hace de DM: ver [Configurar la IA](ia.md) | DM simulado |

## Respaldos

- Todo vive en la carpeta **`data/`** (base de datos e imágenes). Para respaldar, copia esa carpeta con la mesa cerrada.
- **Menú del anfitrión → Descargar la campaña** guarda todo (datos e imágenes) en un `.zip`.
- Cada jugador puede exportar e importar su personaje en JSON desde **Hoja**.
- **Borrar todas las partidas** aparece al final del inicio, **solo en la PC de la mesa** (tus amigos no lo ven ni pueden usarlo). Antes de borrar, guarda un respaldo en `data/respaldos/`.

## Docker (opcional)

```bash
docker build -t dirty-20 .
docker run -d -p 3000:3000 -v dirty20-datos:/app/data --env-file .env --name dirty-20 dirty-20
```

Con Ollama en la misma PC, usa `LLM_BASE_URL=http://host.docker.internal:11434/v1`.

## Problemas comunes

| Problema | Solución |
|---|---|
| «El puerto 3000 ya está en uso» | Ya tienes la mesa abierta en otra ventana. Si no, cambia `PORT` en `.env`. El lanzador cierra solo las mesas que quedaron huérfanas. |
| Tus amigos no pueden entrar | Revisa que la ventana del lanzador siga abierta. Con Cloudflare, el enlace cambia cada vez. |
| Cada quien está en una partida distinta | Tienen que tocar **Unirme** en tu mesa, no «Crear y jugar». Tú debes estar dentro para que aparezca. |
| «Falta la contraseña del sitio» o «Contraseña incorrecta» | Es la de `APP_PASSWORD`. Tras varios intentos fallidos se bloquea unos minutos. |
| El DM no responde | Mira el aviso arriba del campo de texto: o espera a alguien (**Que siga el DM**) o falló la IA (**Reintentar**). |
| Se acabó el presupuesto | Sube `MAX_USD_MES` en `.env` y reinicia la mesa. |
| La página sale en blanco | Recárgala. Si sigue, cierra la mesa y vuelve a abrirla. |
