# Decisiones

Ambigüedades resueltas eligiendo lo más simple.

## Fase 0 — Plan
- **`plan.md` → `ESPECIFICACION.md`**: Windows no distingue mayúsculas, así que `PLAN.md` habría pisado la especificación. Se copió antes de escribir el plan.

## Fase 1 — Base
- **SQLite con `node:sqlite`** (incluido en Node ≥ 22.13) en vez de `better-sqlite3`: no requiere compilar nada en Windows.
- **El servidor corre con `tsx` también en producción**: no hay paso de compilación del servidor; solo `vite build` para el cliente.
- **Un solo proceso en desarrollo**: Fastify monta Vite en modo middleware; recarga en caliente y Socket.IO comparten el puerto.
- **Sesión con cookies firmadas**: `acceso` (contraseña del sitio) y `j_<campaña>` (jugador). El secreto se genera solo y se guarda en la base de datos.
- **Entrar a una campaña**: si el nombre ya existe se pide su PIN; si no existe, solo se puede crear con el enlace de invitación. Los nombres no distinguen mayúsculas ni acentos.
- **Máximo 6 jugadores por campaña** (pensado para 3, con margen).
- **Límites de intentos en memoria**: PIN, 5 fallos por jugador y por IP cada 15 min; contraseña del sitio, 10 por IP cada 15 min. Se reinician al reiniciar el servidor.
- **`trustProxy` activado**: detrás de Cloudflare Tunnel todas las peticiones llegan desde 127.0.0.1; sin esto, un error de PIN bloquearía a todos.
- **Solo el anfitrión ve el enlace de invitación.**
- **Ventaja y desventaja solo con 1d20**, como en las reglas.
- **El sonido de dados se genera con Web Audio** (sin archivos). La preferencia de silencio se guarda en el navegador.
- **Prueba de extremo a extremo con clientes Socket.IO reales** en lugar de navegadores (sin descargar Playwright).
