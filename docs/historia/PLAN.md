# PLAN — Mesa de rol con DM de IA

> La especificación original quedó en `ESPECIFICACION.md` (Windows no distingue `plan.md` de `PLAN.md`).

## Arquitectura (un proyecto, un proceso)

```
src/
  shared/    tipos + esquemas Zod + motor de reglas puro (dados, modificadores, CA, daño, muerte)
  server/    Fastify + Socket.IO
    db/        SQLite (node:sqlite, sin compilación nativa) + migraciones
    auth/      APP_PASSWORD, PIN con hash (scrypt), límite de intentos, cookie firmada
    game/      sala, flujo de turnos, cola (1 llamada IA por campaña), deshacer
    dm/        prompt fijo + contexto variable, herramientas (Zod), validación y reintentos (máx 2)
    llm/       proveedor OpenAI-compatible (DeepSeek) + mock; registro de tokens y tope mensual
    images/    sharp: verifica tipo real, WebP ≤1600 px, miniatura, sin metadatos
  client/    React + Vite + Tailwind (lobby, asistente de personaje, mesa de juego)
content/     JSON del SRD 5.1 ES + trasfondos, aventuras y pregenerados originales
data/        app.db + uploads/  (ignorado por git)
```

- `npm run dev`: Fastify arranca Vite en modo *middleware* → un solo proceso y un solo puerto. `npm start` sirve el build.
- Los 3 clientes reciben el mismo estado por Socket.IO; el servidor es la única fuente de verdad. Al reconectar, el cliente pide `estado completo` y sigue donde iba.
- **IA**: `deepseek-flash` (confirmado en la doc hoy), `thinking: {type: "disabled"}`, `tools` en formato OpenAI. Caché automática por prefijo: el mensaje de sistema = instrucciones + reglas + aventura, siempre idéntico; después resumen + últimos 20 mensajes + estado actual. La narración llega en *streaming*; las herramientas se validan con Zod y se aplican en el servidor.
- **Costo estimado** (precio pico): ~$0.0015 por turno → una sesión de 3 h ≈ $0.20–0.30. El tope de $3/mes da para ~10 sesiones. Descripción de imagen: ~1 000 tokens, una sola vez.
- **Pruebas**: Vitest (unitarias) + e2e con 3 clientes Socket.IO reales contra el servidor y `LLM_PROVIDER=mock`.

## Modelo de datos (SQLite)

| Tabla | Campos clave |
|---|---|
| `campaigns` | id, nombre, tono, aventura_json, anfitrión, token_invitación, estado_json (escena, combate, monstruos, fichas del mapa, tirada pendiente), resumen, pausada |
| `players` | id, campaña, nombre, pin_hash, color, ausente |
| `characters` | id, campaña, jugador, hoja_json (atributos, vida, CA, inventario, conjuros, condiciones, XP) |
| `messages` | id, campaña, turno, tipo (jugador/narración/tirada/sistema), autor, texto, datos_json |
| `turns` | id, campaña, n, acciones_json, snapshot_json (estado + personajes antes del turno, para deshacer) |
| `rolls` | id, campaña, jugador, fórmula, dados, total, CD, éxito, pedida_por_dm |
| `images` | id, campaña, quien_subió, tipo, nombre, etiquetas, descripción, secreta, revelada, archivo, miniatura |
| `journal` | id, campaña, tipo (pista/personaje/misión), texto |
| `llm_usage` | id, campaña, fecha, modelo, tokens_caché, tokens_sin_caché, tokens_salida, usd |

Las hojas y el estado van como JSON validado por Zod: menos tablas y migraciones más simples.

## Fases (cada una cierra con pruebas + commit + resumen de 3 líneas)

1. **Base** — esqueleto, `npm run dev` en Windows/Ubuntu, SQLite, APP_PASSWORD, crear campaña, invitación, entrar con nombre+PIN, sala en tiempo real con chat y dados (`crypto`, ventaja/desventaja, desglose). Pruebas de dados y acceso.
2. **Personajes** — JSON del SRD (razas, 12 clases nv 1–5, conjuros ≤3, equipo, ~30 monstruos), 6 trasfondos originales, asistente de 7 pasos con hoja en vivo, ayudas de términos, "Sorpréndeme", 6 pregenerados, exportar/importar. Pruebas de modificadores, CA, vida.
3. **DM** — `llm/` + mock, las 17 herramientas validadas, flujo de turnos, tiradas pedidas, resumen cada ~15 turnos, costo de sesión, tope mensual, "Reintentar", controles del anfitrión, aventura 1, "Partida rápida", "Anteriormente…". Pruebas de herramientas y e2e de 3 jugadores.
4. **Imágenes** — biblioteca, subida (arrastrar/pegar/celular), descripción automática, `mostrar_imagen`/`pedir_imagen`, secretas, mapa con zoom y fichas sincronizadas.
5. **Combate y pulido** — iniciativa, condiciones, salvaciones de muerte, descansos, subida de nivel, aventuras 2 y 3, "Aventura sorpresa", tutorial, glosario, celular, accesibilidad, exportar zip, Créditos, Dockerfile, README con Cloudflare Tunnel.

## Decisiones iniciales (irán a `DECISIONES.md`)

- `node:sqlite` en vez de `better-sqlite3`: evita compilar en Windows.
- e2e con clientes Socket.IO en lugar de navegadores (Playwright): sin descargar navegadores, prueba el mismo flujo.
- Límite de PIN en memoria (5 intentos / 15 min por jugador e IP).
- Sesión con cookie firmada; sin cuentas ni correos.
