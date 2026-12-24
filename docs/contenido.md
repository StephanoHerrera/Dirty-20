# Contenido de juego

Todo el contenido vive en `content/` como JSON, y se valida con Zod al arrancar y en las pruebas.

| Archivo | Qué contiene | Origen |
|---|---|---|
| `razas.json` | Razas y subrazas | SRD 5.1, resumido |
| `clases.json` | 12 clases del SRD (niveles 1–5, una subclase cada una) y el **Inventor** | SRD 5.1, resumido; Inventor original |
| `conjuros.json` | Conjuros con su texto del SRD en español | SRD 5.1 (script) |
| `monstruos.json` | 32 monstruos para niveles 1–5 | SRD 5.1 (script) |
| `equipo.json` | Armas, armaduras y objetos | SRD 5.1 |
| `habilidades.json` | Habilidades y su característica | SRD 5.1 |
| `trasfondos.json` | 6 trasfondos | Original |
| `pregenerados.json` | 6 personajes listos para jugar | Original |
| `glosario.json` | Términos explicados en lenguaje sencillo | Original |
| `nombres.json` | Generador de nombres por raza | Original |
| `aventuras/*.json` | Aventuras listas para jugar | Original |

## Regla de oro

**Solo SRD 5.1 o contenido original.** No se copia nada de los manuales comerciales (Manual del jugador, Manual de monstruos, suplementos, aventuras publicadas, ni sus traducciones), aunque sea «solo un rasgo» o «solo un monstruo». Las mecánicas (dados, bonos, cómo funciona un conjuro) se pueden reutilizar; los textos, nombres propios y ambientaciones de esos libros, no. Ver [LICENCIAS.md](../LICENCIAS.md).

## Escribir una aventura

Las aventuras se pueden crear sin tocar archivos: en **Nueva campaña**, la IA arma una desde una idea («Aventura sorpresa») o ordena tu bosquejo («Mi propia aventura»). Para agregar una aventura fija al juego, crea un archivo en `content/aventuras/` con este formato (los límites de longitud están en `src/server/dm/aventuras.ts`):

```jsonc
{
  "id": "faro",                       // único, sin espacios
  "titulo": "El faro maldito",
  "sinopsis": "Una o dos frases para elegirla.",
  "duracion": "1 sesión (3 h)",
  "nivel": "1",
  "gancho": "Cómo empieza: qué ven los personajes y por qué les importa.",
  "secreto": "Lo que está pasando de verdad (solo lo ve el DM).",
  "reloj": "Qué pasa si no hacen nada (opcional).",
  "escenas": [                        // de 3 a 7
    {
      "id": "muelle",
      "nombre": "El muelle",
      "tipo": "social",               // social, exploración, combate…
      "descripcion": "Lo que se ve, se oye y se huele.",
      "objetivo": "Qué intentan lograr aquí.",
      "pnj": [{ "nombre": "Marta", "rol": "farera", "personalidad": "nerviosa", "sabe": "qué vio anoche" }],
      "pistas": ["Huellas mojadas que suben al faro"],
      "trampas": [{ "nombre": "Escalón podrido", "deteccion": "Percepción CD 12", "efecto": "1d6 de daño" }],
      "encuentros": [{ "monstruos": [{ "id": "zombi", "cantidad": 2 }], "tactica": "Salen del agua", "alternativa": "Se pueden evitar con sigilo" }],
      "tesoros": [{ "nombre": "Linterna de latón", "cantidad": 1 }],
      "experiencia": 100,
      "salidas": "A dónde se puede ir después."
    }
  ],
  "finales": [{ "nombre": "Salvan al pueblo", "condicion": "Si apagan la luz maldita", "resultado": "Qué pasa después" }],
  "consejos": ["Notas para el DM"]
}
```

Luego regístrala en `src/server/dm/aventuras.ts` (la lista `AVENTURAS`). Los `id` de monstruos deben existir en `monstruos.json`; los que no existen se descartan. Las pruebas revisan que todas las aventuras sean válidas.

## Agregar o cambiar una clase

Cada clase en `clases.json` define dado de golpe, competencias, habilidades a elegir, rasgos por nivel, subclase y, si lanza conjuros, su bloque `conjuros` (característica, lista, tipo, trucos y espacios por nivel). El cálculo de la hoja está en `src/shared/personaje.ts`. Si agregas un recurso nuevo (como los artilugios del Inventor), súmalo en `recursosMaximos` y en la lista de recursos que se recuperan con descanso corto o largo. Agrega una prueba en `tests/reglas.test.ts`.

## Regenerar conjuros y monstruos desde el SRD

Los conjuros y los monstruos se extraen del PDF oficial del SRD 5.1 en español, para que los nombres, números y textos coincidan:

1. Descarga el PDF: <https://media.wizards.com/2023/downloads/dnd/SRD_CC_v5.1_ES.pdf>
2. Conviértelo a texto (necesitas `pdftotext`, de Poppler):

   ```bash
   pdftotext -enc UTF-8 SRD_CC_v5.1_ES.pdf srd.txt
   npx tsx scripts/srd/conjuros.ts srd.txt
   npx tsx scripts/srd/monstruos.ts srd.txt
   ```

3. Corre `npm test` para comprobar que todo sigue siendo válido.

Razas, clases y equipo se escribieron a mano contra el PDF, porque sus tablas no se pueden extraer de forma fiable.
