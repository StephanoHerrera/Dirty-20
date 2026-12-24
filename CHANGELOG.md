# Cambios

Formato basado en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/). Versiones según [SemVer](https://semver.org/lang/es/).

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
