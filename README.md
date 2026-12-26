# 🎲 Dirty 20

**Mesa de rol de fantasía para jugar con amigos, cada quien desde su casa, con una IA como narrador (DM).** Reglas compatibles con la 5.ª edición (SRD 5.1), simplificadas para que se entiendan sin haber jugado nunca. Todo en español.

> *English: Dirty 20 is a self-hosted, Spanish-language tabletop RPG table (5th-edition compatible, SRD 5.1) where an AI narrates and the server enforces the rules. One PC hosts; friends join from any browser.*

![Mesa en computadora](docs/capturas/mesa.png)

*La mesa toma los colores del lugar donde está el grupo. Al empezar un combate, se pone roja:*

![Combate en computadora](docs/capturas/combate.png)

## Qué tiene

- **Solo una PC monta la mesa** (la del anfitrión). Los demás entran desde el navegador de su PC o celular, sin instalar nada.
- **La IA narra; el servidor lleva las cuentas**: vida, inventario, dados, turnos y experiencia. La IA no puede hacer trampa ni aceptar dados inventados: solo cuentan las tiradas que hace la mesa.
- **Funciona con IA gratis**: OpenRouter, Gemini o un modelo local (Ollama), con respaldo automático si una falla. También con DeepSeek, por centavos.
- **Mis personajes**: crea a tu héroe antes de jugar con un tutorial de tres preguntas (o paso a paso) y elige con cuál juegas al entrar a cada partida.
- **Listo para jugar**: 3 aventuras, 6 personajes listos, las 12 clases del SRD más el **Inventor** (clase original), creación de personajes paso a paso y subida de nivel hasta el 5.
- **Reglas que se aplican solas y libertad para jugar**: riesgo anunciado antes de tirar, ventaja por condiciones, concentración, monstruos que atacan sin esperar a la IA, botín que se reparte con un toque, ayudar a otro, inspiración, giro del destino, «ya lo tenía preparado», relojes de amenaza, sesión cero, «saltar esto» anónimo y tarjeta de fin de sesión para compartir.
- **Para la mesa**: el DM puede hablar en voz alta, aviso de «te toca», tiradas tocando la hoja, dados que ruedan en pantalla, votaciones del grupo, sala de espera con código QR, paisajes ilustrados para cada lugar, imágenes propias en la escena y de fondo, mapas con fichas, combate por turnos y diario de pistas.
- **Fácil de entender**: acciones rápidas que escriben la frase por ti, qué número necesitas antes de tirar y una explicación al tocar cualquier palabra técnica.
- **Pensado para el celular**: todo cabe en la pantalla y cada quien ve su hoja con un toque. En la computadora se ve todo a la vez.

| Celular | Hoja de personaje |
|---|---|
| ![Celular](docs/capturas/celular.png) | ![Hoja](docs/capturas/hoja.png) |

## Empezar

**Windows**: descarga el proyecto (botón verde **Code → Download ZIP**, o `git clone`), descomprímelo y haz doble clic en **`Iniciar Mesa.bat`**. El lanzador instala lo que falte, te pide una contraseña y abre la mesa en el navegador. Si quieres, también la abre por internet para tus amigos.

**Linux / macOS**: `./iniciar.sh` (necesitas Node.js 22.13 o más nuevo).

Para probar sin IA, elige **«DM simulado»**. La guía completa (internet, respaldos, problemas comunes) está en **[docs/guia-anfitrion.md](docs/guia-anfitrion.md)**.

## Documentación

| Documento | Para quién |
|---|---|
| [Guía del anfitrión](docs/guia-anfitrion.md) | Instalar, abrir la mesa por internet, respaldos y problemas comunes |
| [Configurar la IA](docs/ia.md) | Elegir proveedor (gratis o de pago), cadena de respaldo, costos y reglas del DM |
| [Arquitectura](docs/arquitectura.md) | Cómo está hecho por dentro: servidor, cliente, motor del DM y base de datos |
| [Contenido](docs/contenido.md) | Escribir aventuras, agregar clases y regenerar conjuros y monstruos del SRD |
| [Contribuir](CONTRIBUTING.md) | Preparar el entorno, pruebas, estilo y reglas del contenido |
| [Seguridad](SECURITY.md) | Cómo se protegen claves y partidas, y cómo reportar un problema |
| [Licencias y créditos](LICENCIAS.md) | Qué licencia tiene cada parte y la atribución del SRD 5.1 |
| [Cambios](CHANGELOG.md) | Qué trae cada versión |

Las decisiones de diseño, una por una, están en [docs/historia/DECISIONES.md](docs/historia/DECISIONES.md).

## Para desarrollar

```bash
npm install
cp .env.example .env      # pon una APP_PASSWORD
npm run dev               # servidor con recarga en caliente en http://localhost:3000
npm test                  # pruebas
npm run typecheck
```

Más detalles en [CONTRIBUTING.md](CONTRIBUTING.md).

## Privacidad

- Todo se guarda en la PC del anfitrión (carpeta `data/`). No hay servidores de terceros, salvo la IA.
- Lo que escriben los jugadores se envía a la IA que configure el anfitrión. Algunos planes gratuitos pueden usar esos textos para entrenar sus modelos; revisa las condiciones de tu proveedor.
- Las claves de la IA viven solo en el archivo `.env` del anfitrión: nunca llegan al navegador, a los registros ni a git.

## Licencia y créditos

El código es **MIT**. El contenido de reglas sale del **SRD 5.1** de Wizards of the Coast LLC, con licencia **CC-BY 4.0**, y el contenido original (aventuras, trasfondos, personajes, Inventor y textos de ayuda) también se publica en **CC-BY 4.0**. Detalles y atribución completa en [LICENCIAS.md](LICENCIAS.md).

Dirty 20 es un proyecto independiente de fans. **No está afiliado, respaldado ni patrocinado por Wizards of the Coast.** Dungeons & Dragons y D&D son marcas registradas de Wizards of the Coast LLC.
