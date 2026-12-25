# Cambios

Formato basado en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/). Versiones según [SemVer](https://semver.org/lang/es/).

## [Sin publicar]

### Agregado
- 🧙 Mis personajes: una sección fuera de las partidas para crear y guardar personajes. Creación rápida tipo tutorial (¿cómo te gusta jugar?, ¿qué tipo de ser eres?, tu nombre) que arma lo demás sola, o paso a paso para elegir cada detalle. Se guardan en el dispositivo y se pasan a otro con Exportar/Importar.
- Al crear una partida o unirte con una invitación eliges con qué personaje juegas; si entras a una mesa sin personaje, se te pregunta ahí.
- En «Mi hoja», botón para guardar en Mis personajes el personaje con el que ya juegas.

### Cambiado
- Interfaz más cálida y amable, con la misma estructura: paleta «taberna a la luz de las velas» (madera y dorado miel en vez de gris frío), letras Nunito y Fraunces incluidas en el proyecto, botones y tarjetas más redondos con relieve suave y respuesta al tocarlos, narración del DM como pergamino, mensajes de jugadores como globos con su color y avisos del sistema como etiquetas discretas.
- La hoja de personaje se acomoda al espacio que tiene (ya no se aprieta en el panel lateral) y sus botones secundarios son más pequeños.

## [1.1.0] - 2026-12-25

### Corregido
- En el celular, la sala de espera ya no se encima sobre la barra de acciones: se desliza dentro de su espacio.

### Agregado
- 🗣️ El DM puede hablar en voz alta (voz del navegador, gratis): botón 🔊 en cada narración y opción para leerlas solas.
- 🔔 Aviso de «te toca»: vibración en el celular, campanita y contador en la pestaña cuando el DM espera tu acción o te pide una tirada.
- 🎲 Tirar desde la hoja: toca el bono de una habilidad, salvación, iniciativa, ataque o daño.
- Dado que rueda en pantalla para tus tiradas (y para cualquier 20 o 1 natural), con brillo dorado o grieta.
- Título de capítulo al llegar a un lugar nuevo, y movimiento lento en la imagen de la escena.
- 🏕️ Sala de espera antes de empezar: quién llegó, con qué personaje, «✅ Estoy listo» y código QR para invitar.
- ⚠️ Riesgo anunciado: antes de una prueba o salvación, el DM dice qué pasa si fallas, y el servidor se lo recuerda al narrar.
- ✨ Inspiración: el DM la da por una buena idea o un buen momento; el jugador la gasta para tirar con ventaja.
- Ventaja y desventaja automáticas por condiciones (envenenado, derribado, invisible, paralizado…), con el porqué a la vista antes y después de tirar.
- Condiciones que se quitan solas: por rondas, al terminar el combate o al descansar; quien está derribado se levanta en su turno.
- 🧭 Sesión cero: dificultad (tranquila, donde nadie muere; heroica; letal), qué le gusta al grupo y temas a evitar, anónimos. También en ⚙️ Anfitrión, para cambiarla a mitad de partida.
- 🧠 Concentración automática: si le pegan a quien mantiene un conjuro, el servidor le pide la salvación de Constitución; a 0 PG la pierde sola.
- 👹 Turnos de monstruos sin IA: el servidor resuelve sus ataques (al azar, al más débil o al más fuerte) y la IA solo narra. El DM puede manejar a mano a los que hablan o huyen.
- 👁️ Percepción pasiva: trampas y emboscadas se revisan sin interrumpir con tiradas.
- 💰 Botín común: los objetos encontrados se toman con un toque (en el celular va plegado para no tapar el chat); el oro se reparte solo, incluso lo que sobra.
- 🤝 Ayudar: das ventaja a la tirada de otro a cambio de tu acción.
- 🌀 Giro del destino: una vez por sesión, cada jugador agrega un detalle al mundo y el DM lo incorpora.
- 🎒 «Ya lo tenía preparado»: una vez por sesión, pagas ahora algo del catálogo (hasta 50 po) que compraste antes de salir.
- 🎭 Reparto del protagonismo y 📈 dificultad que se adapta: el servidor le señala al DM quién lleva rato sin actuar y si el grupo va muy herido o arrasando.
- 📏 Memoria de lo decidido: el DM guarda las reglas que decide y cómo quedó cada PNJ; las reglas se ven en el diario.
- ⏳ Relojes de amenaza visibles, que el DM avanza o que suben solos si el grupo se tarda.
- 🚫 «Saltar esto», anónimo: el DM deja atrás la escena sin saber quién lo pidió (y, si se quiere, el tema queda prohibido).
- 🏁 Fin de sesión: tarjeta con lo que pasó, la experiencia, los momentos destacados y la frase de la noche, lista para compartir en WhatsApp.

## [1.0.0] - 2026-12-24

Primera versión pública.

### Para jugar
- Mesa en tiempo real para varios jugadores desde PC o celular, con una IA como DM y el servidor llevando las reglas.
- Reglas compatibles con la 5.ª edición (SRD 5.1) simplificadas: 9 razas, 12 clases del SRD y el Inventor (original), niveles 1 a 5.
- Asistente de personaje paso a paso, 6 personajes listos, subida de nivel, hoja, inventario, conjuros y diario.
- 3 aventuras listas, aventuras generadas desde una idea y aventuras armadas desde un bosquejo propio.
- Combate por turnos con iniciativa, tiradas pedidas por el DM, dados de un clic, votaciones del grupo.
- Imágenes de la escena y fondo del lugar, mapas con fichas, biblioteca que la IA describe y usa.
- El DM no acepta dados escritos a mano; no espera a quien se desconectó.

### Para el anfitrión
- Lanzador de doble clic para Windows (y `iniciar.sh` para Linux/macOS): instala, configura y abre la mesa por internet con Tailscale Funnel (enlace fijo) o Cloudflare.
- Cadena de IA principal → respaldo → salvavidas (OpenRouter, Gemini, DeepSeek, Ollama o cualquier API compatible con OpenAI), con tope de gasto mensual.
- Controles del anfitrión: pausar, deshacer, rehacer, ausentes, corregir hojas, exportar la campaña y borrar todas las partidas (solo desde su PC).

[Sin publicar]: https://github.com/StephanoHerrera/Dirty-20/compare/v1.1.0...HEAD
[1.1.0]: https://github.com/StephanoHerrera/Dirty-20/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/StephanoHerrera/Dirty-20/releases/tag/v1.0.0
