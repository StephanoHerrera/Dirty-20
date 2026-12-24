# Cambios

Formato basado en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/). Versiones según [SemVer](https://semver.org/lang/es/).

## [Sin publicar]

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
- 🧭 Sesión cero: dificultad (tranquila, donde nadie muere; heroica; letal), qué le gusta al grupo y temas a evitar, anónimos.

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

[1.0.0]: https://github.com/StephanoHerrera/Dirty-20/releases/tag/v1.0.0
