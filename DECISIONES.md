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

## Fase 2 — Personajes
- **Contenido extraído del PDF con scripts** (`scripts/srd/`): conjuros y monstruos se sacan del texto del SRD en español, así los nombres, números y descripciones coinciden con el PDF. Razas, clases y equipo se escribieron a mano contra el PDF (sus tablas no se pueden extraer de forma fiable).
- **Rasgos resumidos en lenguaje sencillo** en lugar de copiar el texto completo del SRD: el objetivo es que alguien sin experiencia los entienda. Los conjuros sí llevan su descripción completa del SRD.
- **Una subclase por clase** (la única que trae el SRD) y se asigna sola al llegar a su nivel.
- **Distancias por zonas**: alcance hasta 18 m = «cerca», más = «lejos», toque = cuerpo a cuerpo.
- **Vida al subir de nivel: siempre la media** del dado (d8 → 5), sin tirar. Más simple y sin malas rachas.
- **Rasgos que requieren elegir entre muchas opciones** (invocaciones del brujo, metamagia, enemigo predilecto) se describen en la hoja y se acuerdan con el DM; no tienen selector propio.
- **Estilo de combate solo se elige para el guerrero** en la creación (es el único que lo tiene en nivel 1). Paladín y explorador lo elegirán al subir de nivel.
- **Las tiradas de 4d6 se hacen en el servidor** pero se pueden repetir en el asistente; el servidor solo valida que cada valor esté entre 3 y 18.
- **Equipo sin costo**: el paquete recomendado se puede editar libremente (quitar o agregar objetos del catálogo).
- **Un personaje por jugador y campaña.** Editar reemplaza la hoja pero **el servidor conserva su estado** (vida, condiciones, espacios usados); el navegador no puede cambiarlo.
- **Imagen del personaje**: por ahora retrato con iniciales; la subida de imágenes llega en la Fase 4.
- **Créditos**: página `/creditos` con la atribución exacta que pide el SRD 5.1.
- **Monstruos fuera del paquete del cliente**: solo los usa el servidor.

## Fase 3 — DM
- **Dos herramientas extra además de las 17**: `usar_recurso` (gastar espacios de conjuro, furia, ki…) y `descansar` (descanso corto o largo). Sin ellas la IA tendría que llevar esas cuentas «de palabra», lo que rompe la regla de oro.
- **Cuándo responde el DM**: fuera de combate, cuando todos los jugadores presentes (no ausentes) enviaron su acción, o cuando alguien pulsa «Que el DM responda ya». En combate, en cuanto actúa el personaje en turno.
- **Ataques resueltos enteros por el servidor**: cuando un jugador tira un ataque pedido por el DM, el servidor compara con la CA del monstruo y, si impacta, tira y aplica el daño del arma (dados dobles en crítico). Los ataques de monstruos (`tirar_dm` tipo ataque) funcionan igual contra la CA real del personaje. La IA solo narra.
- **La iniciativa de los jugadores también la tira el servidor** al empezar el combate, para no frenar la partida.
- **Sugerencias**: la IA termina cada turno con un bloque `SUGERENCIAS:` que el servidor separa de la narración.
- **Charla fuera del juego**: casilla «Fuera del juego»; esos mensajes no se mandan a la IA. Los tiros libres sí aparecen en el historial, marcados como «no pedidos».
- **Lo que llega mientras el DM piensa** (acciones, tiradas) se aplica al terminar su turno, para no pisar el estado.
- **Si la API falla**, se restaura el estado previo al turno (vida, mensajes, acciones) y aparece «Reintentar».
- **Llamadas inválidas**: el error vuelve a la IA; tras 2 reintentos se le quitan las herramientas y narra sin ellas.
- **Resumen** cada 15 turnos con una llamada sin herramientas; en cada turno se manda el resumen + los últimos 20 mensajes.
- **Costo**: se calcula con la tarifa de **hora pico** de DeepSeek (la más cara), para que la estimación nunca se quede corta. Se muestra el gasto de la campaña y el del mes (todas las campañas) contra el tope.
- **Razonamiento apagado** (`thinking: disabled`) solo cuando `LLM_BASE_URL` es de DeepSeek; otros proveedores podrían rechazar ese parámetro.
- **Deshacer**: se guardan los últimos 20 turnos; deshacer devuelve las acciones a «pendientes» para poder rehacer.
- **Partida rápida**: usa «El Molino de los Susurros» y reparte pregenerados distintos a quien entra, hasta 6.
- **«Anteriormente…»**: muestra el resumen de la historia (o la última narración si aún no hay resumen) al abrir la campaña, una vez por sesión del navegador.
- **Salvaciones de muerte**: por ahora, el daño a un personaje que ya está a 0 PG suma un fallo; el flujo completo (tirar al empezar el turno) llega en la Fase 5.
