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

## Fase 4 — Imágenes
- **Cuatro tipos**: personaje, mapa, objeto y «lugar o criatura» (uno solo, como dice la especificación).
- **Subida como binario** (`application/octet-stream`), sin formularios multipart: una dependencia menos.
- **Tipo real por los primeros bytes** (PNG, JPG, WebP); el nombre o el content-type no cuentan. GIF y todo lo demás se rechaza.
- **Procesado con `sharp`**: WebP a 1600 px máximo (calidad 82), miniatura de 320 px, y una copia de 768 px que solo se manda a la IA para describirla. Los metadatos (EXIF, GPS) se eliminan; antes se endereza la foto según su orientación.
- **Tope de 8 MB**: el servidor lee hasta 9 MB para poder responder con un mensaje claro; el navegador revisa el tamaño antes de subir.
- **Descripción por IA una sola vez**, en segundo plano. Si la IA falla o se acabó el presupuesto, la imagen queda lista con el nombre que puso el jugador y sin descripción: nunca bloquea.
- **Tipo «que lo decida la IA»** por defecto al subir; el jugador corrige nombre, tipo, descripción y etiquetas.
- **Secretas**: solo las ven quien la subió y el DM (la IA). El anfitrión tampoco, porque no es el DM. Se revelan a mano o cuando el DM las muestra.
- **El anfitrión puede poner una imagen en la escena** (además del DM), para poder usar un mapa aunque la IA no lo muestre.
- **Fichas**: cualquiera puede mover cualquier ficha (es una mesa entre amigos). Las posiciones se guardan por mapa, aparte del estado del juego, para que mover fichas no choque con el turno del DM. Con teclado: flechas.
- **Retrato del personaje**: se sube desde el asistente (paso Identidad) o se elige de la biblioteca. Un retrato de otra campaña (al importar) se descarta.
- **`dar_objeto` acepta una imagen**, para que una espada subida aparezca como tesoro en el inventario.

## Fase 5 — Combate y pulido
- **Salvaciones de muerte**: al llegar el turno de alguien a 0 PG, el servidor le pide la tirada (botón «Tira salvación de muerte»). 10+ éxito, 1 natural = dos fallos, 20 natural = se levanta con 1 PG; 3 éxitos = estable, 3 fallos = muerto. Recibir daño a 0 PG suma un fallo (dos si es crítico). Fuera de combate no se tiran: el DM decide con curación o Medicina.
- **Muerto** solo vuelve con `curar` + `revivir: true` (magia como Revivir).
- **Subir de nivel**: botón en «Mi hoja» cuando la PX alcanza. Pide solo lo que toca en ese nivel (mejora de característica en 4, estilo de combate de paladín y explorador en 2, habilidades y pericias del bardo en 3, trucos y conjuros nuevos). La vida sube con la media del dado. La PX la lleva el servidor: el jugador no puede cambiarla ni subir de nivel sin ella.
- **Aventuras prehechas**: 3 originales (El Molino de los Susurros, La Feria de las Máscaras, La Torre del Lobo Gris), validadas con un esquema común.
- **Aventura sorpresa y bosquejo propio**: misma estructura, validada con Zod. Los monstruos que no estén en el catálogo se descartan. El bosquejo en JSON con el formato del juego se usa sin IA; si la IA falla, se guarda el bosquejo como texto y el DM lo sigue.
- **Modelos abiertos o gratuitos** (pedido del dueño): cualquier API compatible con OpenAI; con URL local (Ollama, LM Studio) no se pide clave y el costo es 0. Precios configurables para otros servicios. Tiempo de espera de la IA ampliado a 3 minutos para modelos locales lentos.
- **Jugadores por campaña**: configurable con `MAX_JUGADORES` (8 por defecto, hasta 20), pedido del dueño («n jugadores»).
- **Lanzador de doble clic** (`Iniciar Mesa.bat` → `scripts/iniciar.ps1`; `iniciar.sh` en Linux), pedido del dueño en vez de un instalador .exe: revisa Node (ofrece instalarlo con winget), instala dependencias solo si cambiaron, construye la página si hay cambios, crea `.env` la primera vez con preguntas, arranca la mesa, abre el navegador, muestra la dirección para la red local y abre el túnel rápido de Cloudflare copiando el enlace.
- **Túnel rápido** (`trycloudflare.com`): gratis y sin cuenta, pero el enlace cambia cada vez. Para un enlace fijo se documenta el túnel con nombre.
- **Exportar campaña**: solo el anfitrión; zip con `campana.json` (sin PIN) e `imagenes/`. Incluye las imágenes secretas (es la campaña completa).
- **Celular**: pestañas abajo (Mesa, Grupo, Mi hoja); un punto rojo avisa si te piden una tirada.
- **Accesibilidad**: los textos grises tenues pasaron a un tono con contraste AA sobre el fondo oscuro.
- **Carga ligera**: el asistente de personajes y los créditos se cargan solo cuando se usan. El resto pesa ~215 KB comprimido (casi todo, los conjuros del SRD) y queda en caché del navegador.
- **Registros**: en producción el servidor solo muestra advertencias y errores, para que la ventana del lanzador sea legible.

## Después de la Fase 5 — Primera prueba del dueño
- **Clase Inventor (original)**, pedida por el dueño («no hay artificiero»). El artificiero no está en el SRD 5.1 (es de un manual comercial), así que no se copia: el Inventor es una clase diseñada para esta mesa con rasgos y textos propios. Mitad lanzador de Inteligencia desde nivel 1 (lista de mago, prepara Int + mitad del nivel, 2 trucos), d8, armadura ligera y media, armas sencillas. Rasgo propio: **Artilugios** (bomba de humo, gancho, chispazo, remiendo), 1 + Int usos (mínimo 2) por descanso corto. Subclase Mecanista en nivel 3. Los créditos del SRD no aplican a esta clase.
- **El DM simulado «se ciclaba»** porque no es una IA: respondía siempre la misma frase. Ahora varía la reacción, repite lo que hizo el jugador, rota las sugerencias y, al empezar, avisa que es de prueba y cómo poner una IA de verdad.
- **Tailscale Funnel en el lanzador**, pedido del dueño (amigos en otras casas). Se usa primero si Tailscale está instalado y conectado: da un enlace `https://….ts.net` **fijo** y los amigos no instalan nada. Corre en primer plano, así que se cierra junto con la ventana. La primera vez abre la página para activar Funnel en la cuenta. Si falla, se usa Cloudflare como antes.
- **MQTT descartado** para esto: un broker solo mueve mensajes; los amigos seguirían sin poder abrir la página de la mesa, y el broker también necesitaría estar expuesto a internet. Socket.IO ya hace ese trabajo; lo que faltaba era el enlace público.
- **Cadena de IA** (pedido del dueño): principal → respaldo → salvavidas, configuradas con `LLM_*`, `LLM_RESPALDO_*` y `LLM_SALVAVIDAS_*`. Ante cualquier error de la API se pasa a la siguiente; un error de programación no se esconde. Ante un límite, una caída, una clave inválida o falta de saldo, esa IA descansa 5 minutos; otros errores (por ejemplo, un modelo sin visión al describir una imagen) no la castigan. Si una IA falla a media respuesta, se borra lo que alcanzó a escribir. Con respaldo, la espera máxima por IA remota baja a 90 s.
- **Configuración del dueño**: OpenRouter `nvidia/nemotron-3.5-super-vl:free` de principal (de los gratuitos con herramientas, el que respondía y era rápido el 23 dic 2026: GLM y Gemma estaban saturados), Gemini `gemini-flash-lite-latest` de respaldo (el `gemini-flash-latest` no permite apagar el razonamiento y estaba saturado) y DeepSeek de salvavidas.
- **Costo por proveedor**: OpenRouter informa el costo real; los `:free`, Gemini (se asume el plan gratuito) y los modelos locales cuentan 0; lo demás se estima con la tabla de DeepSeek o con los precios de `.env`.
- **Razonamiento**: se apaga en DeepSeek, OpenRouter y Gemini. Si el modelo obliga a razonar, se detecta al primer rechazo y se usa el mínimo.
- **Gemini exige devolver la «firma» de cada llamada a herramienta** (`extra_content`); se guarda y se reenvía tal cual.
- **Vista escena** (pedido del dueño): imagen o mapa grande arriba, chat en medio y dados de un clic abajo; tira de miniaturas para hojear la biblioteca (solo uno la ve) y «Mostrar a todos». Se puede volver a la vista anterior con un botón; se recuerda por navegador.
- **Cualquier jugador pone una imagen en la escena** (antes solo el anfitrión): las imágenes se generan por fuera y cualquiera las sube y las muestra. Mesa entre amigos, igual que las fichas.
- **`URL_PUBLICA`**: dirección fija (Tailscale Funnel) para el enlace de invitación, que antes usaba la dirección desde la que el anfitrión abría la página (`localhost`, inútil para los amigos). El lanzador la guarda sola y, si existe, abre Funnel sin preguntar.
- **Acceso directo en el escritorio**: el lanzador lo ofrece una sola vez.
- **Mesas en juego en el inicio.** Con el enlace fijo, los amigos caían en el inicio y creaban su propia partida. Ahora el inicio muestra las mesas con alguien conectado y un botón «Unirme» (usa la invitación de esa mesa). Solo lo ve quien ya pasó la contraseña del sitio, que es el candado real; las partidas sin nadie conectado no aparecen.
- **Cerrar la ventana cierra la mesa.** El servidor y el túnel quedan amarrados a la ventana del lanzador con un Job Object de Windows («matar al cerrar»): se cierre como se cierre, el puerto queda libre. Además, al abrir, el lanzador cierra una mesa huérfana (sin ventana) que se haya quedado con el puerto; una mesa con su ventana abierta no se toca.
- **Borrar todas las partidas** (pedido del dueño): botón en el inicio que solo aparece y solo funciona en la PC de la mesa. Lo que entra por Tailscale Funnel o Cloudflare llega desde 127.0.0.1 pero con sus cabeceras (`tailscale-funnel-request`, `x-forwarded-for`, `cf-connecting-ip`); con cualquiera de ellas se rechaza, porque los amigos también tienen la contraseña del sitio. Antes de borrar se guarda un respaldo en `data/respaldos/<fecha>` (base de datos e imágenes). El gasto de IA del mes se conserva para que el tope siga contando.
- **El DM no espera a quien se desconectó.** Antes esperaba a todos los personajes no ausentes, y si alguien cerraba la página la mesa se veía «muerta». Ahora solo espera a los conectados (si no hay nadie conectado, a todos), y vuelve a revisar cuando alguien se va. El aviso «⏳ El DM espera a: …» con «▶️ Que siga el DM» quedó arriba de la barra, visible en el celular.
- **Votaciones** (pedido del dueño): cualquiera con personaje abre una (las sugerencias del DM vienen como opciones, o escriben otras, de 2 a 5). Votan los que juegan: con personaje, no ausentes y conectados. Se cierra sola cuando votaron todos, o la cierra quien la abrió o el anfitrión. Empate: lo decide un dado. Lo que gana va al DM como la acción de todo el grupo. Vive en memoria: si el servidor se reinicia, se vuelve a abrir.
- **Fondo fijo del lugar** (pedido del dueño): una imagen tenue detrás del chat, aparte de lo que se muestra en la escena. Cualquiera la pone o la quita; el DM la conserva al cambiar de lugar (solo los jugadores la cambian). Si nadie muestra nada, la escena enseña el fondo.
- **Borrar imágenes** desde la vista de escena (🗑️): solo quien la subió o el anfitrión, como ya permitía el servidor.
- **Barra para celular**: una sola línea con ➕ (acciones rápidas y «fuera del juego»), el texto, el dado elegido (se recuerda) con 🎲 para tirar de un clic, y ➤. Las sugerencias van en una fila deslizable. La imagen de la escena se puede plegar, y la página usa la altura real del celular (100dvh).
- **Trucos del alto elfo mago o inventor**: su truco de raza sale de la misma lista que los de clase, así que se eligen juntos (clase + 1). Antes se contaban como de clase y marcaba «3 de 2».
- **Los dados solo los tira la mesa.** El prompt lo dice explícito (también que sea claro y justo con lo que no se puede hacer), y el servidor agrega una nota junto a cualquier acción donde el jugador anuncia un resultado («saqué 20», «crítico», «+10 de bonificación») para que el DM lo ignore y pida la tirada.

## Mesa más viva (pedido del dueño)

- **Voz del DM con la del navegador** (Web Speech): gratis, sin IA ni servidor. Prefiere voz es-MX. Apagada por defecto; cada quien la activa con 🗣️.
- **«Te toca»** se calcula en el navegador: tirada pedida, turno en combate o el DM esperando su acción. Avisa una vez por cambio (vibración, campanita, contador en el título si la pestaña está oculta).
- **Tirar desde la hoja** usa el tiro libre con etiqueta: no resuelve nada en la historia (las tiradas que cuentan las pide el DM), así no se abre la puerta a dados «a conveniencia».
- **Dado animado** en SVG y CSS, sin biblioteca 3D: pesa nada y funciona en cualquier celular. Solo para tus tiradas y los 20/1 naturales de cualquiera, para no saturar. Respeta «reducir movimiento».
- **Sala de espera** con «Estoy listo» en memoria (no hace falta guardarlo). **QR** con `qrcode-generator` (MIT, sin dependencias): hacer un codificador QR propio no valía la pena.

## Reglas automáticas con libertad (pedido del dueño)

- **Riesgo anunciado obligatorio** en pruebas y salvaciones (`riesgo` en `pedir_tirada`): sin él, la herramienta devuelve error para que la IA lo corrija. En ataques no hace falta (el riesgo es obvio). Si fallan, el resultado le recuerda a la IA el riesgo para que no invente un castigo peor.
- **Ventaja/desventaja por condiciones** con reglas del SRD simplificadas para zonas: «derribado» siempre da ventaja a quien ataca (no se distingue cuerpo a cuerpo de distancia). Paralizado, aturdido, inconsciente y petrificado fallan solas las salvaciones de Fuerza y Destreza. La misma función calcula el modo en el servidor y lo muestra en la pantalla antes de tirar.
- **Inspiración** como sí/no por personaje (como en el SRD), solo para tiradas que pide el DM. Se llama «inspiración» a secas para no confundirla con la Inspiración bárdica.
- **Duraciones** en el estado del juego, no en cada personaje. Fuera de combate, cada turno del DM cuenta como 10 rondas (un minuto, aprox.). Un descanso vence todo lo que dure rondas.
- **Sesión cero** en el estado del juego (también editable desde ⚙️ Anfitrión a mitad de partida): dificultad y enfoque solo los cambia el anfitrión; temas a evitar los agrega cualquiera y el aviso a la mesa no dice quién. En «tranquila», el tercer fallo de muerte deja al personaje estable en vez de muerto (lo hace el servidor, no la IA).

## El resto de la lista (pedido del dueño)

- **Concentración**: el DM la marca con la herramienta `concentracion`; el servidor pide la salvación (CD = mayor entre 10 y la mitad del daño). Si llegan varios golpes antes de tirar, se junta en una sola salvación con la CD más alta (simplificación). Los descansos la terminan.
- **Monstruos automáticos**: `siguiente_turno` resuelve los ataques sin pasar por la IA (más rápido y barato). Sin posiciones en el mapa no se puede «atacar al más cercano»: las tácticas son al azar, al más débil o al más fuerte; en «letal», por defecto al más débil. Nunca atacan a quien ya está en el suelo. Los monstruos sin ataques, los `manual` y los que el DM quiera controlar (`automatico: false`) los resuelve la IA.
- **Percepción pasiva**: el aviso a la mesa dice quién nota algo, pero no qué (eso lo narra el DM).
- **Botín**: tomar es de uno en uno o todo, sin turnos ni reservas; si dos quieren lo mismo, para eso están las votaciones.
- **Ayudar** solo fuera de combate (en combate se hace en tu turno, como acción escrita) y cuenta como tu acción del turno.
- **Sesión** = desde que se empieza (o desde el último «🏁 Terminar la sesión») hasta que el anfitrión la termina. El giro del destino y «ya lo tenía preparado» son uno por sesión. «Ya lo tenía preparado» solo con objetos y armas del catálogo de hasta 50 po, para no comprar armaduras ni cosas mágicas.
- **Giro del destino** va al DM en su propia etiqueta `<giro>` con la regla de que cambia la historia, no las reglas (no da objetos, oro ni éxitos). No cuenta como la acción del jugador.
- **Protagonismo y ritmo** los calcula el servidor (turnos sin actuar ≥ 3; vida promedio del grupo y de los enemigos) y se los pasa a la IA como sugerencia: la IA decide cómo.
- **Memoria**: hasta 40 recuerdos (los más viejos se olvidan). Las reglas se muestran en el diario; lo que el DM piensa de los PNJ no, porque puede ser secreto.
- **Relojes**: máximo 3. Los que avanzan solos suben un paso por turno del DM fuera de combate; al llenarse, el aviso le llega al DM en el siguiente turno.
- **Saltar esto** no guarda quién lo pidió en ningún lado (ni en el mensaje ni en el estado). El DM responde de inmediato si no hay tiradas pendientes.
- **Fin de sesión**: los números (experiencia, mejor tirada, 20 y 1 naturales, enemigos derrotados, giros) los cuenta el servidor; la IA solo escribe el «qué pasó» y elige la frase. Si la frase no aparece tal cual en lo que escribió un jugador, no se usa (para que la IA no la invente). Sin IA, la tarjeta sale igual con los números.

## Mis personajes (pedido del dueño)

- **Se guardan en el navegador** (`localStorage`), no en el servidor: no hay cuentas, y pedir nombre y PIN solo para guardar personajes complicaba la entrada. Para cambiar de dispositivo están Exportar e Importar JSON. Borrar los datos del navegador los borra.
- **Creación rápida**: tres preguntas en lenguaje de quien nunca ha jugado («¿cómo te gustaría jugar?» → clase; «¿qué tipo de ser eres?» → raza, con ⭐ las que suben su característica principal; nombre y trasfondo opcionales). Lo demás (características, habilidades, equipo, conjuros) se elige solo con el mismo generador de «Sorpréndeme». Siempre se puede pasar al asistente completo con «Ajustar a detalle».
- **Al llevarlo a una mesa** el servidor lo valida igual que cualquier personaje, sin estado ni retrato (las imágenes son de cada campaña), y con la experiencia mínima de su nivel: lo que diga el archivo no cuenta. Un personaje que ya juega en esa mesa no se reemplaza al volver a entrar.
- Se pregunta en tres lugares: al crear la partida, al unirse por invitación y, si se entra sin personaje, con una ventana en la mesa. En la partida rápida, sin elegir, sigue tocando uno listo.

## Interfaz más humana (pedido del dueño)

- **Sin cambiar la estructura**: el cambio se hizo redefiniendo las escalas `stone` y `amber` de Tailwind en `index.css` (neutros cálidos y dorado miel), más unas pocas clases (`superficie`, `pergamino`, `narracion`). Así toda la app cambia de golpe y cada pantalla sigue igual por dentro.
- **Letras incluidas** con `@fontsource-variable` (Nunito para leer, Fraunces para títulos y narración), con licencia OFL. No se usan Google Fonts para no mandar la IP de los jugadores a terceros y para que funcione sin internet. Se fijó la versión 5.3.0 (de julio de 2026) en vez de la recién publicada.
- La narración usa Fraunces un poco más ligera (peso 360, eje SOFT): a tamaño de lectura la normal se ve pesada.
- La hoja de personaje usa *container queries* (`@container`): se acomoda al panel donde está y no al tamaño de la pantalla.

## Interfaz nueva (pedido del dueño)

Pidió una interfaz «muy intuitiva», que funcione igual de bien en celular y computadora, donde cada elemento se distinga, que no predomine el negro, con mucho ambiente de fantasía, animaciones, modernidad y, sobre todo, practicidad y fluidez. Se rehízo toda la parte visual; las reglas y el servidor quedaron casi iguales.

- **«La interfaz viaja con el grupo»**: en vez de una paleta fija, el nombre del lugar elige un paisaje y un color, y toda la mesa se tiñe de él. Es la forma más barata de que cada escena se sienta distinta: no usa IA ni imágenes que descargar, y el DM no tiene que hacer nada especial. Si no reconoce el lugar, usa un camino al aire libre.
- **Un significado por color y por forma.** Pergamino solo para la voz del DM, tarjetas blancas para lo que se usa, dorado para la acción principal. Héroes en círculo y enemigos en hexágono, para que se distingan también sin ver los colores. Lo que tiene canto abajo se puede tocar.
- **Las acciones rápidas escriben, no ejecutan**: arman la frase en la caja de texto y el jugador la manda (o la cambia). Así quien empieza sabe qué puede hacer y quien ya sabe no pierde libertad. El servidor no cambia.
- **Probabilidad a la vista** antes de tirar: enseña cómo funciona el juego sin explicar fórmulas. Usa la misma función de ventaja que el servidor.
- **Dados en `<canvas>` sin biblioteca 3D**: el resultado lo decide el servidor antes; la animación solo termina en esa cara. El chat no muestra el resultado hasta que el dado cae.
- **Se quitó «Volver a la vista anterior»** y la sección Grupo del celular: el grupo ya va en el escenario, con su vida alrededor de cada ficha; al tocarla se ve el detalle.
- **Iconos en lugar de emojis**: cada sistema dibuja los emojis distinto y no toman el color de su familia. El servidor sigue mandando los avisos con emoji (se guardan así en la historia) y la pantalla los cambia por su icono.
- **Letras**: Texturina (títulos, con aire de libro antiguo), Alegreya (narración, hecha para leer mucho) y Nunito (botones y datos). Reemplazan a Fraunces.
- **Contraste revisado con números** en las 19 paletas, las 9 familias y los 12 colores de jugador: texto de 4.5 o más e iconos de 3 o más (WCAG AA).
- **Fluidez medida**: con 300 mensajes en la historia y nada pasando, el hilo principal del navegador trabaja menos del 1 % del tiempo. Con el procesador limitado a la cuarta parte, cada tecla responde en unos 40 ms (mediana).
- **Archivos comprimidos al construir** (`.br` y `.gz`) en lugar de comprimir en cada petición: la PC del anfitrión no trabaja de más y no hace falta otra dependencia.
