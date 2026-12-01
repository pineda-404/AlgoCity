# AlgoCity · Cambios de la entrega final (v1.0)

CC451-A Interacción Humano-Computador · UNI 2026-II
Rama local de trabajo: `entrega-final` (creada desde `main`, commit `534262b`).

Este documento explica **qué se cambió, por qué y dónde está en el código**. Los cambios cubren los cuatro pedidos de la entrega final:

1. Agregar más algoritmos.
2. Mejorar el audio: poder **parar o silenciar** al asistente mientras habla.
3. Integrar las mejoras que salieron de la **evaluación de usabilidad del Laboratorio 13**, pantalla por pantalla.
4. Mejorar el diseño **responsive (celular)**.

| Antes (PC03) | Ahora (entrega final) |
|---|---|
| 6 algoritmos, 13 ejercicios | **9 algoritmos, 19 ejercicios** (3 mapas del campus UNI) |
| La voz solo se callaba diciendo “silencio” o al tocar el micrófono | **Botón “Parar voz”**, tecla **S**, comandos “para / basta / silencio” y botón **Narración: sí/no** |
| Sin guía inicial ni referencia de atajos | **Guía rápida de 3 pasos** y panel **“Atajos y comandos”** siempre visible |
| En celular la práctica se desbordaba a los costados (≈630 px de ancho) | Sin desborde a 375 px; acciones fijas abajo; menú en una fila deslizable |
| 56 pruebas | **74 pruebas** |
| `npm start` fallaba en Windows | `npm start` funciona en Windows, macOS y Linux |

---

## 1. Algoritmos nuevos

Se agregaron **3 algoritmos** usando la interfaz `Engine` (un archivo por algoritmo + registro en `ENGINES`), tal como promete la HU-23 / RNF-10. No se cambió ningún motor existente.

| Algoritmo | Metáfora urbana | Cómo se juega (voz, texto o botón) | Ejercicios | Tipo de error que aprende el perfil |
|---|---|---|---|---|
| **Insertion Sort** | Cada edificio nuevo camina a la izquierda hasta encontrar su lote; la *zona ordenada* se marca en verde. | “intercambia” (`I`) / “avanza” (`A`) — los mismos comandos que Bubble Sort | `e14` Edificios que llegan uno a uno (básico), `e15` Bibliotecas UNI por aforo (intermedio, con nombres de bibliotecas) | `insertar-clave` |
| **Búsqueda binaria** | Una avenida ordenada: se mira el edificio del **MEDIO** y se apaga la mitad descartada. | “izquierda” (`←`) / “derecha” (`→`) / **“encontrado”** (`E`, acción nueva) | `e16` Buscar el edificio de 23 pisos (básico), `e17` Laboratorio con 45 lugares (intermedio: el valor **no está**, se llega al tramo vacío) | `buscar-mitad` |
| **DFS (búsqueda en profundidad)** | Un explorador recorre la red de metro: avanza siempre a una estación nueva y regresa solo cuando no hay salida. Se muestra la **pila**. | “visita B”, clic o teclado sobre la estación | `e18` Explorador del metro (intermedio), `e19` Campus UNI en profundidad (avanzado) | `visitar-profundidad` |

Cada algoritmo nuevo tiene todo lo que tienen los anteriores: pseudocódigo resaltado, explicación del “embotellamiento” con la condición incumplida, 3 niveles de pistas, modo examen, **variantes generadas para ti** (`generateVariant`), **“Usar mis datos”** (en búsqueda binaria se pide además el valor a buscar y los datos se ordenan solos), validación de variantes del LLM, respuestas sin conexión del Arquitecto Jefe (complejidad, “¿por qué?”, reflexión final) y recomendación en el recorrido curricular.

**Orden curricular nuevo** (lo usa “Mi ciudad” para recomendar el siguiente reto): Bubble → Insertion → Búsqueda binaria → Merge → Quick → BST → BFS → DFS → Dijkstra.

### Dónde está

| Archivo | Cambio |
|---|---|
| [`shared/engines/insertion.ts`](AlgoCity/shared/engines/insertion.ts) | **Nuevo.** Motor de Insertion Sort. |
| [`shared/engines/binary.ts`](AlgoCity/shared/engines/binary.ts) | **Nuevo.** Motor de búsqueda binaria. |
| [`shared/engines/graph.ts`](AlgoCity/shared/engines/graph.ts) | Motor `dfs` (reutiliza el estado de grafos; la cola funciona como pila). |
| [`shared/engines/index.ts`](AlgoCity/shared/engines/index.ts) | Registro de los 3 motores y helper `ES_GRAFO`. |
| [`shared/types.ts`](AlgoCity/shared/types.ts) | Nuevos `AlgorithmId`, tipos de error, acción `found` y campo `objetivo`. |
| [`shared/commands.ts`](AlgoCity/shared/commands.ts) | Comando “encontrado / es este / lo tengo”. |
| [`shared/exercises.ts`](AlgoCity/shared/exercises.ts) | Nombres, variantes, datos propios y validación de los nuevos algoritmos. |
| [`shared/profile.ts`](AlgoCity/shared/profile.ts) | Orden curricular y etiquetas de los nuevos errores. |
| [`shared/llm/LLMProvider.ts`](AlgoCity/shared/llm/LLMProvider.ts), [`prompts.ts`](AlgoCity/shared/llm/prompts.ts) | Textos sin conexión y formato de variantes para los nuevos algoritmos. |
| [`data/mock/ejercicios.json`](AlgoCity/data/mock/ejercicios.json) | 6 ejercicios nuevos (`e14`–`e19`). |
| [`web/src/city/Scene.tsx`](AlgoCity/web/src/city/Scene.tsx), [`Buildings.tsx`](AlgoCity/web/src/city/Buildings.tsx), [`Metro.tsx`](AlgoCity/web/src/city/Metro.tsx) | Escenas: zona ordenada, cartel “MEDIO”, tramo activo y pila de DFS. |
| [`web/src/screens/Catalogo.tsx`](AlgoCity/web/src/screens/Catalogo.tsx) | Íconos, enfoque de variantes y formulario de datos propios (campo “Valor a buscar”). |

> **Agregar otro algoritmo más adelante:** crear `shared/engines/<nombre>.ts` que implemente `Engine`, registrarlo en `ENGINES`, agregar su id a `AlgorithmId`/`ALGORITHMS` y ejecutar `npm run typecheck`: TypeScript señala cada lugar que falta completar (nombres, íconos, textos).

---

## 2. Audio: parar o silenciar al asistente

**Problema:** cuando el Arquitecto Jefe empezaba a hablar no había forma visible de cortarlo; había que esperar a que terminara.

**Solución:** cuatro formas equivalentes de cortar la voz al instante (RF-05: todo comando tiene equivalente por botón, teclado y voz):

| Forma | Dónde |
|---|---|
| Botón **“Parar voz”** flotante | Aparece arriba, en **cualquier pantalla**, solo mientras el asistente habla. Incluye “Silenciar siempre”, que apaga la narración. |
| Botón **“Parar voz”** en el mando | Debajo del campo de texto de la práctica. Cuando no habla, el mismo lugar muestra **“Narración: sí / no”** para apagarla o encenderla sin ir a Preferencias. |
| Tecla **S** | En cualquier pantalla (no se activa si estás escribiendo). |
| Voz o texto | “para”, “basta”, “stop”, “silencio”, “deja de hablar”, “para la voz”. Una pregunta como “¿para qué sirve el pivote?” **no** se confunde con “para”. |

**Mejoras técnicas del modelo de audio** ([`web/src/voice/voice.ts`](AlgoCity/web/src/voice/voice.ts)):

- La narración se divide en **frases**: se puede cortar entre frases y se evita el corte que hace Chrome en textos de más de ~15 s.
- `tts.subscribe()` avisa cuándo empieza y termina la voz (así aparece y desaparece el botón).
- `tts.cancel()` invalida las frases pendientes; una narración cortada no “revive”.
- Se leen mejor los símbolos: `A[3]` → “A de 3”, `′` → “minutos”, además de `≤`, `≥`, `→`, `∞`.

Archivos: [`web/src/components/VozControl.tsx`](AlgoCity/web/src/components/VozControl.tsx) (**nuevo**), [`CommandBar.tsx`](AlgoCity/web/src/components/CommandBar.tsx), [`App.tsx`](AlgoCity/web/src/App.tsx), [`shared/commands.ts`](AlgoCity/shared/commands.ts).

---

## 3. Mejoras del Laboratorio 13 (evaluación de usabilidad)

Resultados del informe `04_Informe_Evaluacion_Lab13_AlgoCity.docx` (P01, PC de escritorio, Chrome): ASQ = 2,00 en ambas tareas; PSSUQ OVERALL 2,88, SYSUSE 2,50, INFOQUAL 3,00 e **INTERQUAL 3,67** (benchmark 2,49). Los puntos débiles fueron el **ítem 13** (interfaz agradable = 6), los **ítems 10 y 12** (encontrar y organizar la información = 4), el **ítem 6** (volverse productivo rápido = 4) y los **5 errores de la Tarea 2** (Dijkstra en el campus UNI).

### 3.1 De la recomendación al cambio

| Recomendación del informe | Prioridad | Qué se hizo |
|---|---|---|
| 1. Rediseño visual y armonía de paneles (ítem 13) | Alta | Paneles, lienzo y mando con el mismo radio, sombra y cabecera; mando con borde superior en lugar de marco pesado; cabeceras de panel uniformes con flecha para plegar. |
| 2. Referencia rápida persistente de atajos y comandos (ítems 10 y 12) | Alta | Panel **“Atajos y comandos”** en la práctica, con las teclas propias de cada algoritmo, más `Z`, `P`, `R`, `S`, `M`, `?`. Abierto en computadora y plegado en celular. |
| 3. Micro-guía inicial de 3 pasos (ítem 6) | Media | **Guía rápida** (mirar la ciudad → decidir como prefieras → qué hacer si te equivocas). Sale la primera vez; se puede saltar y volver a abrir con el botón “Guía rápida”. |
| 4. Reforzar la guía en Dijkstra (5 errores en la Tarea 2) | Media-alta | Las **estaciones candidatas** tienen un anillo ámbar punteado y el **tramo** por el que se llegaría también se marca. Vale para Dijkstra, BFS y DFS. Además “¿por qué?” sin error previo ahora explica la regla del algoritmo en lugar de no responder nada útil. |
| 5. Ampliar la muestra a P02–P06 | Operativa | No es un cambio de código: **queda pendiente** para el equipo (ver §6). |

### 3.2 Revisión pantalla por pantalla

| Pantalla | Cambio |
|---|---|
| P01 Bienvenida | Estilo unificado; el botón “Parar voz” funciona aquí también. |
| P02 Preferencias | El botón “Probar voz” ahora se puede cortar. |
| P03 Mi ciudad | Recomienda también los nuevos algoritmos según el orden curricular. |
| P04 Catálogo | 9 algoritmos con ícono propio; el texto ya no dice “Seis algoritmos”; “Usar mis datos” pide el valor a buscar en la búsqueda binaria. |
| **P05 Práctica** | Guía rápida, panel de atajos, paneles plegables (Plano del algoritmo, Estado), candidatas resaltadas en mapas, botón Parar voz / Narración en el mando, nuevas escenas. |
| P06 ¿Qué puedo decir? | Incluye “Encontrado (E)” y “Silencio / para / basta (S)”. |
| P07 Resumen | La reflexión hablada se puede cortar; preguntas de reflexión para los 3 algoritmos nuevos. |
| P08–P09 Salas | Las salas aceptan los algoritmos nuevos (el servidor usa los mismos motores). |
| P10 Perfil | Dominio por los 9 algoritmos; barras legibles en celular. |
| P11 Panel docente | Tabla de progreso con desplazamiento horizontal propio en celular. |

Archivos: [`web/src/components/GuiaInicial.tsx`](AlgoCity/web/src/components/GuiaInicial.tsx) (**nuevo**), [`PracticeView.tsx`](AlgoCity/web/src/components/PracticeView.tsx), [`Metro.tsx`](AlgoCity/web/src/city/Metro.tsx), [`styles.css`](AlgoCity/web/src/styles.css).

---

## 4. Diseño responsive (celular)

Probado en Chrome con viewport de **375 × 812 px**: sin desplazamiento horizontal en Práctica, Mi ciudad, Catálogo, Salas, Perfil y Preferencias.

| Problema | Solución |
|---|---|
| **Error que ya existía:** en celular la práctica medía ≈630 px y se desbordaba a los costados (el SVG imponía su ancho a la columna). | `minmax(0, 1fr)` y `min-width: 0` en la rejilla de práctica. |
| El menú ocupaba 2–3 filas. | Menú en **una fila deslizable**; logo y controles más compactos. |
| Al bajar a leer, los botones de acción quedaban lejos. | **Acciones del algoritmo fijas abajo** (sticky) en pantallas ≤ 980 px. |
| La respuesta del asistente quedaba muy abajo (panel lateral). | En celular se muestra **el último mensaje del asistente** justo debajo de la pregunta. |
| Mando de voz apretado. | Micrófono + campo en una fila, “Enviar” a todo el ancho; frases rápidas en carrusel horizontal. |
| Botones bajo el lienzo se amontonaban en varias filas. | Carrusel horizontal. |
| Diálogos difíciles de alcanzar con el pulgar. | Diálogos como **hoja inferior** en celular. |
| Barras de Perfil/Sala con columnas fijas. | La barra pasa a su propia fila. |
| El aviso de voz podía tapar las acciones fijas. | En celular el aviso “Parar voz” va **arriba**, a todo el ancho. |

---

## 5. Otros arreglos

- **`npm start` en Windows:** el script usaba `NODE_ENV=production …`, que no existe en PowerShell/cmd. Ahora es `tsx server/index.ts --produccion` y el servidor fija `NODE_ENV` solo.
- **`npm run capturas`:** recorre los 9 algoritmos y marca la guía rápida como vista para que no tape las capturas.
- `.gitignore` ignora `.vite/` (caché de Vite) y `.claude/`.
- Versión `1.0.0` en `package.json`.

---

## 6. Cómo verificar

```bash
npm install
npm test            # 74 pruebas (18 nuevas: motores nuevos, parar voz, "encontrado")
npm run typecheck
npm run dev         # http://localhost:5173
```

Recorrido manual sugerido:

1. **Algoritmos → Búsqueda binaria → “Buscar el edificio de 23 pisos”.** Aparece la guía rápida. Pulsa `←` (error a propósito): se ve el embotellamiento y la explicación. Luego `→`, `←`, `E`.
2. Mientras el asistente habla, pulsa **Parar voz**, la tecla **S** o escribe **“para”**: se calla al instante.
3. **DFS → “Campus UNI en profundidad”**: las candidatas tienen anillo ámbar punteado y abajo se ve la pila.
4. **Insertion Sort → “Bibliotecas UNI por aforo”**: la zona ordenada crece de izquierda a derecha.
5. En las herramientas de desarrollo de Chrome, activa la vista de celular (375 px) y repite el paso 3.

### Qué se verificó y qué no

| Verificado | No verificado (pendiente) |
|---|---|
| 74 pruebas y `typecheck` sin errores; `npm run build` correcto; `npm start` en Windows responde. | No se probó en un **celular real** ni en Safari/Firefox (solo Chrome con viewport emulado de 375 px). |
| En Chrome: guía, error de búsqueda binaria, botón Parar voz, tecla S y comando “para” (la voz pasa de hablando a detenida); DFS con candidatas y pila en 375 px; sin desborde horizontal en 6 pantallas. | El **micrófono** no se probó con voz real (se usó el campo de texto, que llega al mismo intérprete). |
| | Las capturas de `docs/img/pc03` son de la PC03: **no** se regeneraron con los algoritmos nuevos (`npm run capturas` necesita Chrome y la app en marcha). |
| | Recomendación 5 del Lab 13: falta evaluar a más participantes (P02–P06) y volver a medir PSSUQ para comprobar si INTERQUAL mejora. |
