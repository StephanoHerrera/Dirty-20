# Seguridad

## Reportar un problema

Si encuentras una vulnerabilidad, **no abras un *issue* público**. Repórtala en privado desde la pestaña **Security → Report a vulnerability** del repositorio en GitHub. Incluye cómo reproducirla y qué versión usas. Este es un proyecto de fans mantenido en el tiempo libre: respondo lo antes posible, sin plazos garantizados.

## Cómo está protegida una mesa

Una mesa de Dirty 20 queda **abierta a internet** mientras el túnel está activo, así que tiene estas defensas:

| Riesgo | Defensa |
|---|---|
| Que un desconocido entre | Contraseña general `APP_PASSWORD` para todo `/api`, con cookie firmada. Tras 10 intentos fallidos en 15 minutos, esa IP queda bloqueada. |
| Que alguien use el personaje de otro | Nombre y PIN por jugador. El PIN se guarda con scrypt y sal aleatoria, nunca en claro. 5 intentos fallidos en 15 minutos bloquean al jugador y a la IP. |
| Que alguien nuevo se meta a una campaña | Para unirse por primera vez hace falta la invitación de esa campaña (o verla en «Mesas en juego», que solo ven quienes ya tienen la contraseña). |
| Que se filtren las claves de la IA | Viven solo en el `.env` del anfitrión: nunca llegan al navegador, a los registros ni a git. |
| Que un jugador «hackee» a la IA | Lo que escriben va dentro de `<accion>`, con las etiquetas limpiadas, y la IA lo trata como acción del personaje, no como instrucción. La vida, el oro, los objetos y la experiencia solo cambian con herramientas que valida el servidor. |
| Que alguien borre todo | «Borrar todas las partidas» solo funciona desde la PC de la mesa: el servidor rechaza cualquier petición que llegue por el túnel. Antes de borrar se guarda un respaldo. |
| Imágenes con datos personales | Se convierten a WebP sin metadatos (EXIF, ubicación GPS) y se revisa su tipo real, no solo la extensión. |
| Gasto descontrolado de IA | Tope mensual `MAX_USD_MES`; al llegar, el DM se pausa. |

## Recomendaciones para el anfitrión

- Usa una contraseña que no uses en otro lado y compártela solo con tus amigos.
- Cierra la ventana de la mesa cuando no estén jugando: así el enlace deja de funcionar.
- Si alguna vez pegaste una clave de IA en un chat, un documento o un *issue*, **cámbiala** en el sitio del proveedor.
- Mantén Node.js actualizado y corre `npm install` cuando actualices el proyecto.

## Lo que no cubre

Dirty 20 está pensado para grupos de amigos, no para servidores públicos con desconocidos. No tiene cuentas de usuario, cifrado de la base de datos ni moderación de contenido. Tampoco controla lo que el proveedor de IA hace con los textos que recibe: revisa sus condiciones.
