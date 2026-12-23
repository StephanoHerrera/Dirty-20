# 🎲 Mesa del DM

Mesa privada de Dungeons & Dragons (reglas 5e simplificadas) para jugar con amigos, cada quien desde su casa, con una IA como Dungeon Master. Todo en español.

- **Solo una PC monta la mesa** (la del anfitrión). Los demás entran desde el navegador de su PC o celular, sin instalar nada: aunque su equipo sea modesto.
- La IA narra; **el servidor lleva las cuentas** (vida, inventario, dados, turnos), así que la IA no puede hacer trampa.
- Incluye 3 aventuras, 6 personajes listos, las 12 clases del SRD más el **Inventor** (clase original), creación de personajes paso a paso, mapas con fichas y más.

---

## Jugar en 15 minutos (Windows)

1. **Descarga la mesa**: copia esta carpeta a tu PC (o `git clone`).
2. **Doble clic en `Iniciar Mesa.bat`** (la primera vez te ofrece un acceso directo «Mesa del DM» en el escritorio). La primera vez:
   - Si no tienes **Node.js**, te ofrece instalarlo (o descárgalo de <https://nodejs.org>, versión LTS) y vuelves a abrirlo.
   - Instala lo necesario (unos minutos, solo la primera vez).
   - Te pide una **contraseña** para la mesa y **quién será el DM** (ver abajo). Para probar, elige «DM simulado».
3. Se abre el navegador en `http://localhost:3000`. Entra con tu contraseña y pulsa **⚡ Partida rápida**.
4. El lanzador pregunta si quieres **abrir la mesa por internet**. Di que sí: te da un enlace `https://…` (ya copiado) para pegar en el chat de tus amigos, junto con la contraseña. Si tienes Tailscale, el enlace es fijo (ver «Jugar por internet»).
5. Copia el **enlace de invitación** que aparece en la mesa (panel izquierdo) y compártelo. Tus amigos lo abren, escriben su nombre y un PIN, y ya tienen personaje asignado.
6. Cuando estén todos, pulsa **⚔️ Empezar aventura**.

Para cerrar la mesa, cierra la ventana del lanzador. Todo queda guardado: la próxima vez, doble clic otra vez y siguen donde iban.

> Si están en la misma red Wi-Fi, no necesitan el túnel: el lanzador muestra una dirección tipo `http://192.168.0.10:3000`. La primera vez Windows puede preguntar si Node puede usar la red: acepta en «redes privadas».

### Ubuntu / Linux / macOS

```bash
./iniciar.sh            # pregunta si abrir el túnel
./iniciar.sh --tunel    # lo abre sin preguntar
```

Necesitas Node.js 22.13 o más nuevo, y `cloudflared` para jugar por internet (paquete `.deb` de <https://github.com/cloudflare/cloudflared/releases>).

---

## ¿Quién hace de DM? (IA)

Se configura en el archivo `.env` (el lanzador lo crea; puedes editarlo con el Bloc de notas). Cambiar de IA no requiere tocar el código.

| Opción | Costo | Notas |
|---|---|---|
| **DM simulado** (`LLM_PROVIDER=mock`) | Gratis | **No es una IA**: frases de prueba que se repiten, solo para probar que la mesa funciona. Para jugar de verdad usa otra opción. |
| **DeepSeek** (recomendado) | ~US$0.20–0.30 por sesión de 3 h | Necesitas una clave de <https://platform.deepseek.com>. |
| **Modelo local con Ollama** | Gratis | Corre en la PC del anfitrión. Necesita una PC con buena memoria (≈8 GB libres para un modelo de 7–8B) y es lento sin tarjeta gráfica. Los modelos pequeños narran peor y se equivocan más. |
| **Otro servicio compatible con OpenAI** | Depende | Hay servicios con modelos gratuitos con límites de uso; revisa sus condiciones actuales. Debe soportar *tool calling*. |

Ejemplos de `.env`:

```ini
# DeepSeek
LLM_PROVIDER=openai
LLM_BASE_URL=https://api.deepseek.com
LLM_MODEL=deepseek-flash
LLM_API_KEY=tu-clave

# Ollama (gratis, local): instala https://ollama.com y luego: ollama pull qwen2.5:7b
LLM_PROVIDER=openai
LLM_BASE_URL=http://localhost:11434/v1
LLM_MODEL=qwen2.5:7b
LLM_API_KEY=
```

### IA de respaldo (principal → respaldo → salvavidas)

Puedes poner hasta tres IA. Si la principal falla, se cae o llega a su límite diario, el turno lo responde la de respaldo y, si también falla, la salvavidas. Nadie en la mesa tiene que hacer nada. La que falló descansa 5 minutos antes de volver a intentarse.

```ini
# Principal: OpenRouter, modelo gratis (50 peticiones al día; 1000 si alguna vez compraste 10 créditos)
LLM_BASE_URL=https://openrouter.ai/api/v1
LLM_MODEL=nvidia/nemotron-3.5-super-vl:free
LLM_API_KEY=sk-or-...

# Respaldo: Gemini (clave gratis en https://aistudio.google.com)
LLM_RESPALDO_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai/
LLM_RESPALDO_MODEL=gemini-flash-lite-latest
LLM_RESPALDO_API_KEY=...

# Salvavidas: DeepSeek (centavos)
LLM_SALVAVIDAS_BASE_URL=https://api.deepseek.com
LLM_SALVAVIDAS_MODEL=deepseek-flash
LLM_SALVAVIDAS_API_KEY=sk-...
```

Los modelos gratis de OpenRouter a veces están saturados (error 429): por eso conviene el respaldo. Los modelos `:free` y Gemini cuentan como costo 0 en el tope de gasto; OpenRouter informa el costo real de los de pago.

- **Tope de gasto**: `MAX_USD_MES=3`. Al llegar, el DM se pausa con aviso. El gasto se ve arriba en la mesa.
- Los modelos locales cuentan como costo 0. Para otros servicios puedes fijar precios (US$ por millón de tokens) con `LLM_PRECIO_ENTRADA`, `LLM_PRECIO_CACHE` y `LLM_PRECIO_SALIDA`.
- La clave de la IA vive solo en tu PC: nunca llega al navegador de nadie.
- Si la IA no responde, la partida no se pierde: aparece «Reintentar».

---

## Aventuras

Al crear una campaña («Nueva campaña») eliges:

- **📚 Lista para jugar**: El Molino de los Susurros (nivel 1), La Feria de las Máscaras (nivel 1–2) o La Torre del Lobo Gris (nivel 2–3).
- **🎲 Aventura sorpresa**: escriben una idea y la IA arma la aventura completa.
- **✍️ Mi propia aventura**: pega tu bosquejo o sube un `.txt`, `.md` o `.json`. La IA lo ordena en escenas, personajes, pistas y combates **respetando lo que escribiste**. Si ya viene en el formato del juego (como los archivos de `content/aventuras/`), se usa tal cual sin gastar IA. Si la IA falla, el DM sigue tu bosquejo como texto.

---

## Otras opciones de `.env`

```ini
APP_PASSWORD="contraseña-de-la-mesa"   # obligatoria
PORT=3000
MAX_JUGADORES=8                         # por campaña (hasta 20)
DATA_DIR=data                           # dónde se guardan partidas e imágenes
```

## Respaldos

- Todo vive en la carpeta `data/` (base de datos e imágenes). Copia esa carpeta para respaldar.
- El anfitrión puede **exportar la campaña completa** (datos e imágenes, en .zip) desde ⚙️ Anfitrión.
- Los personajes se exportan e importan en JSON desde «Mi hoja».

## Jugar por internet: más detalles

Tus amigos **no instalan nada**: solo abren un enlace `https://…` en su navegador. El lanzador abre ese enlace de una de dos formas:

**1. Tailscale Funnel (recomendado si ya usas Tailscale): enlace fijo.**
Si tienes Tailscale instalado y con sesión iniciada, el lanzador lo usa primero. El enlace se ve como `https://tu-pc.tu-red.ts.net` y **es siempre el mismo**, así que se lo pasas a tus amigos una vez.
- La primera vez Tailscale pide activar Funnel en tu cuenta: el lanzador abre la página, pulsas «Enable» y regresas. Solo se hace una vez.
- Tus amigos **no** necesitan Tailscale ni cuenta.
- A mano: `tailscale funnel 3000` (se cierra con Ctrl+C).

**Enlace fijo dentro de la mesa:** el lanzador guarda la dirección de Funnel en `.env` como `URL_PUBLICA=https://tu-pc.tu-red.ts.net`. Con eso, el enlace de invitación de la mesa ya trae la dirección pública aunque tú abras la mesa como `localhost`, y las siguientes veces Funnel se abre solo, sin preguntar.

**2. Túnel rápido de Cloudflare (sin cuenta).** Si no tienes Tailscale, el lanzador ofrece instalar `cloudflared`. El enlace `https://…trycloudflare.com` cambia cada vez que abres la mesa. A mano:

```bash
cloudflared tunnel --url http://localhost:3000
```

En los dos casos el enlace solo funciona mientras la ventana del lanzador está abierta.

Seguridad: la mesa pide la contraseña general (`APP_PASSWORD`) y cada jugador entra con su nombre y PIN (los intentos están limitados y los PIN se guardan cifrados). Comparte la contraseña solo con tus amigos.

## Docker (opcional)

```bash
docker build -t mesa-dm .
docker run -d -p 3000:3000 -v mesa-datos:/app/data --env-file .env --name mesa mesa-dm
```

Con Ollama en la misma PC, usa `LLM_BASE_URL=http://host.docker.internal:11434/v1`.

## Problemas comunes

| Problema | Solución |
|---|---|
| «El puerto 3000 ya está en uso» | Ya hay una mesa abierta, o cambia `PORT` en `.env`. |
| Tus amigos no pueden entrar | Revisa que la ventana del lanzador siga abierta y que usen el enlace nuevo del túnel. |
| «Falta la contraseña del sitio» | Escribe la contraseña de `APP_PASSWORD`. |
| La IA tarda o falla | Pulsa «Reintentar». Con Ollama, verifica que esté abierto y el modelo descargado. |
| Se acabó el presupuesto | Sube `MAX_USD_MES` en `.env` y reinicia la mesa. |

---

## Para desarrollar

```bash
npm install
cp .env.example .env      # pon una APP_PASSWORD
npm run dev               # servidor + recarga en caliente, en http://localhost:3000
npm test                  # pruebas
npm run typecheck
```

Estructura: `src/server` (Fastify + Socket.IO + SQLite), `src/client` (React + Vite + Tailwind), `src/shared` (reglas y validación con Zod), `content/` (contenido del SRD y aventuras en JSON). Decisiones de diseño en `DECISIONES.md`.

Conjuros y monstruos se regeneran desde el SRD 5.1 en español:

```bash
pdftotext -enc UTF-8 SRD_CC_v5.1_ES.pdf srd.txt
npx tsx scripts/srd/conjuros.ts srd.txt
npx tsx scripts/srd/monstruos.ts srd.txt
```

## Créditos

Esta obra incluye materiales extraídos del Documento de referencia del sistema 5.1 ("SRD 5.1") de Wizards of the Coast LLC, disponible en <https://dnd.wizards.com/es/resources/systems-reference-document>, con licencia Creative Commons Atribución 4.0 Internacional (<https://creativecommons.org/licenses/by/4.0/legalcode.es>). Trasfondos, personajes, aventuras y textos de ayuda son originales de este proyecto.
