# AlgoCity · Observaciones de la entrega final

CC451-A Interacción Humano-Computador · UNI 2026-II
Rama de trabajo: `entrega-silabo` (creada desde `main`, commit `6385c09`).

Este documento atiende las cuatro observaciones de la revisión de la entrega final:

| Observación | Qué se hizo | Sección |
|---|---|---|
| Añadir **Cerrar sesión** | Botón en la barra (o en el menú ☰ del celular) y en **Mi perfil**. Antes de salir guarda el progreso en el servidor y muestra el **código personal** para volver a entrar. | [1](#1-cerrar-sesión-y-código-personal) |
| Verificar que **los datos se guarden** (BD, en observación) | Base de datos **SQLite** en el servidor. Cada cambio del perfil se sube solo; el progreso sobrevive a cerrar sesión, borrar el navegador, cambiar de equipo o reiniciar el servidor. | [2](#2-base-de-datos) |
| Agregar algoritmos del **sílabo de Fundamentos / Algoritmos 1** | **8 algoritmos nuevos** (17 en total) y **20 ejercicios nuevos** (39 en total), agrupados por familia en el catálogo. | [3](#3-algoritmos-del-sílabo) |
| **Lighthouse**: Performance ≥ 80 | Code splitting, compresión Brotli/gzip, caché de archivos con hash y correcciones de diseño. **Las 9 pantallas, en Desktop y Mobile, quedan entre 86 y 100** en Performance, con **100 en Accesibilidad y en Buenas prácticas**. | [4](#4-métricas-lighthouse) |

---

## 1. Cerrar sesión y código personal

- **Dónde:** botón **Cerrar sesión** en la barra superior. En pantallas de menos de 768 px está dentro del menú **☰ Menú**, la recomendación 2 del Lab 13. También está en **Mi perfil → Mi cuenta**.
- **Qué hace:**
  1. Sube a la base de datos los cambios pendientes.
  2. Si el estudiante aún no tenía **código personal** (por ejemplo `ANA-4821`), se lo muestra para que lo anote.
  3. Borra el perfil de este dispositivo y vuelve a la bienvenida.
  4. Si no hay conexión, avisa y ofrece **Reintentar** o **Salir sin guardar**. Nunca borra progreso sin preguntar.
- **Volver a entrar:** en la bienvenida, **“Ya tengo un código personal”**. Funciona en el mismo dispositivo o en otro.
- **Perfiles simulados** (demostración): no se guardan en el servidor; al salir se descartan.
- **Mi perfil → Mi cuenta** muestra:
  - el código;
  - el estado de la copia (“Guardado en el servidor a las 10:42”);
  - el botón **Guardar ahora**.
- **Borrar mis datos** borra también la copia del servidor.

> **Decisión de diseño:** el ingreso es con **código personal, sin contraseña**. Es un proyecto de curso, sin datos sensibles; con el código basta para no perder el progreso, y se evita pedir correo o contraseña. El servidor solo deja sobrescribir o borrar un perfil a quien envía su código.

| Archivo | Cambio |
|---|---|
| [`web/src/components/Sesion.tsx`](../web/src/components/Sesion.tsx) | **Nuevo.** Diálogo “¿Cerrar sesión?” e indicador del estado de guardado. |
| [`web/src/state/sync.ts`](../web/src/state/sync.ts) | **Nuevo.** Subir, bajar y borrar el perfil en el servidor. |
| [`web/src/state/store.tsx`](../web/src/state/store.tsx) | Sincronización automática (1 s después de cada cambio, y al recuperar la conexión) y `guardarAhora()`. |
| [`web/src/App.tsx`](../web/src/App.tsx) | Botón Cerrar sesión y menú ☰ en celular. |
| [`web/src/screens/Bienvenida.tsx`](../web/src/screens/Bienvenida.tsx), [`Perfil.tsx`](../web/src/screens/Perfil.tsx) | Entrar con código; sección Mi cuenta. |

## 2. Base de datos

- **Motor:**
  - **SQLite**, incluido en Node (`node:sqlite`, Node 22.5 o superior). No necesita instalar nada.
  - Con un Node más antiguo, guarda lo mismo en un **archivo JSON con escritura atómica**.
- **Archivo:** `data/db/algocity.sqlite` (ignorado por git). Otra carpeta con la variable `DB_DIR`.
- **Tablas:**

  | Tabla | Columnas |
  |---|---|
  | `usuarios` | id, código, nombre, rol, fechas |
  | `perfiles` | el perfil completo en JSON |
  | `sesiones` | una fila por ejercicio: algoritmo, pasos, errores, pistas, duración, nota |

  Borrar un usuario borra en cascada su perfil y sus sesiones.
- **API:**

  | Ruta | Para qué |
  |---|---|
  | `PUT /api/perfiles/:id` | Guarda el perfil. Lo llama la app sola. |
  | `GET /api/perfiles/codigo/:codigo` | Entrar con código. |
  | `DELETE /api/perfiles/:id` | Borrar mis datos. |
  | `GET /api/db/estado` | Revisar la BD: motor, archivo, número de usuarios y de sesiones, última escritura. |

- **Validación:** el servidor no confía en lo que llega. Revisa la forma del perfil, el tamaño (máx. 1 MB) y el código antes de sobrescribir.

### Cómo verificar que los datos se guardan

1. `npm run dev`, entra como invitado y termina un ejercicio (por ejemplo **Torres de Hanói → Mudanza de tres pisos**).
2. Abre `http://localhost:3001/api/db/estado`: aparece `"usuarios": 1, "sesiones": 1`.
3. **Mi perfil → Mi cuenta:** anota el código. Pulsa **Cerrar sesión → Guardar y cerrar sesión**.
4. Detén el servidor (`Ctrl+C`) y vuelve a iniciarlo.
5. En la bienvenida: **Ya tengo un código personal**, escribe el código y pulsa **Entrar**. Vuelven el nombre, la ciudad con su edificio y el historial.

Se verificó así en Chrome, con el perfil `JNV-2141`. También lo comprueban las pruebas automáticas [`tests/db.test.ts`](../tests/db.test.ts): guardar, cerrar, reabrir el archivo y recuperar por código, con SQLite y con el respaldo JSON.

## 3. Algoritmos del sílabo

Se agregaron los 8 algoritmos pedidos con la misma interfaz `Engine` de los anteriores. Cada uno tiene:

- motor determinista que valida cada paso;
- escena urbana;
- explicación del error (“embotellamiento”) y 3 niveles de pistas;
- modo examen;
- variantes generadas para el estudiante y **“Usar mis datos”**;
- respuestas sin conexión del Arquitecto Jefe;
- tipo de error propio, que aprende el perfil adaptativo.

| Algoritmo | Metáfora urbana | Cómo se juega | Ejercicios |
|---|---|---|---|
| **Torres de Hanói** | Mudanza de pisos entre tres lotes A, B y C | Elegir el movimiento (“de A a C”, tecla 1–6) | `e22` 3 discos, `e23` 4 discos |
| **Floyd (Liebre y Tortuga)** | Dos vehículos en una ruta de buses | “avanza”, “se encontraron”, “fin de la ruta” | `e24`, `e25` (sin ciclo), `e26` |
| **Shunting-Yard** | Patio de maniobras: vagones a la salida o a la vía de espera (pila) | “a la salida”, “apila”, “desapila” | `e33`, `e34`, `e39` (con `^` asociativo a la derecha) |
| **Recorridos de árbol** (pre, in y postorden) | Visitar plazas de un sistema de avenidas | Clic o “visita 40” | `e27` preorden, `e28` inorden, `e29` postorden |
| **Heap Sort** (con Heapify) | Torres que se hunden hasta su lugar | “intercambia” / “avanza” | `e20`, `e21` |
| **Rotaciones AVL** | Avenidas que se rebalancean; se ve el factor de equilibrio | Bajar izquierda/derecha y elegir rotación (ok, LL, RR, LR, RL) | `e30`, `e31`, `e32` |
| **Hash con sondeo lineal** | Estacionamiento de m lugares: si está ocupado, se prueba el siguiente | “inserta aquí” / “siguiente” | `e35` (m = 7), `e36` (m = 11) |
| **Búsqueda por rango en Quadtree** | Mapa del campus dividido en cuadrantes | Explorar o descartar cuadrantes; incluir o descartar puntos | `e37` campus UNI, `e38` |

- **Catálogo por familias:** Ordenamiento · Búsqueda y dispersión · Árboles · Recursión, listas y pilas · Grafos. Hay enlaces para saltar a cada familia.
- **Algoritmos con opciones** (Hanói, Floyd, AVL): las opciones aparecen como botones numerados y también se eligen por voz (“de A a C”, “rotación doble izquierda-derecha”) o con las teclas 1–6.
- **Pseudocódigo:** el resaltado nunca revela la respuesta antes de que el estudiante decida.

| Archivo | Cambio |
|---|---|
| [`shared/engines/`](../shared/engines) | **Nuevos:** `heap`, `hanoi`, `floyd`, `shunting`, `traversal`, `avl`, `hash`, `quadtree` y `opciones` (acciones con opciones). |
| [`shared/types.ts`](../shared/types.ts), [`exercises.ts`](../shared/exercises.ts), [`profile.ts`](../shared/profile.ts), [`commands.ts`](../shared/commands.ts) | Tipos, familias, variantes, datos propios, orden curricular y comandos por opción. |
| [`web/src/city/Silabo.tsx`](../web/src/city/Silabo.tsx) | **Nuevo.** Las 8 escenas. |
| [`data/mock/ejercicios.json`](../data/mock/ejercicios.json) | 20 ejercicios nuevos (`e20`–`e39`). |
| [`tests/silabo.test.ts`](../tests/silabo.test.ts) | **Nuevo.** 16 pruebas: soluciones, errores, comandos, variantes y datos propios. |

## 4. Métricas Lighthouse

### Procedimiento

Es el mismo del Lab 13 (DevTools → Lighthouse), con dos cambios: se mide **cada pantalla** y se usa la **build de producción**. El Lab 13 midió el servidor de desarrollo de Vite, que sirve el código sin empaquetar ni comprimir.

- **Categorías:** Performance, Accessibility y Best Practices.
- **Modos:** Desktop y Mobile; Mobile con la emulación y el throttling por defecto de Lighthouse 12.
- **Pantallas:** las 9 —bienvenida, preferencias, inicio (Mi ciudad), catálogo, práctica, resumen, salas, sala y perfil—, cada una con una sesión iniciada y en **carga en frío** (sin caché).

Para repetir la medición:

```bash
npm run build && npm start                 # http://localhost:3001
npm i --no-save lighthouse@12 puppeteer-core@23
node scripts/lighthouse.mjs http://localhost:3001 docs/lighthouse
```

[`scripts/lighthouse.mjs`](../scripts/lighthouse.mjs) guarda, por pantalla y modo:

- el informe HTML (`docs/lighthouse/<modo>-<pantalla>.html`);
- una captura del informe (`…-informe.png`);
- una captura de la pantalla medida (`…-pantalla.jpg`);
- la tabla resumen, en [`docs/lighthouse/resultados.md`](lighthouse/resultados.md).

### Resultados (2 de diciembre de 2026, Chrome 158, Lighthouse 12)

| Pantalla | Desktop: Perf. | Desktop: Acc. | Desktop: BP | Mobile: Perf. | Mobile: Acc. | Mobile: BP | Mobile: FCP / LCP |
|---|---|---|---|---|---|---|---|
| Bienvenida | **100** | 100 | 100 | **94** | 100 | 100 | 2,3 s / 2,6 s |
| Preferencias | **100** | 100 | 100 | **93** | 100 | 100 | 2,2 s / 2,8 s |
| Mi ciudad | **100** | 100 | 100 | **96** | 100 | 100 | 2,0 s / 2,3 s |
| Catálogo | **100** | 100 | 100 | **94** | 100 | 100 | 2,2 s / 2,7 s |
| Práctica | **100** | 100 | 100 | **91** | 100 | 100 | 2,3 s / 3,1 s |
| Resumen | **100** | 100 | 100 | **93** | 100 | 100 | 2,2 s / 2,9 s |
| Salas | **100** | 100 | 100 | **94** | 100 | 100 | 2,2 s / 2,7 s |
| Sala | **99** | 100 | 100 | **86** | 100 | 100 | 2,3 s / 3,6 s |
| Mi perfil | **100** | 100 | 100 | **92** | 100 | 100 | 2,2 s / 2,7 s |

**Comparación con el Lab 13 (pantalla Preferencias):**

| Modo | Lab 13 | Ahora |
|---|---|---|
| Desktop | 76 | **100** |
| Mobile | 57 (FCP 8,6 s, LCP 15,6 s) | **93** (FCP 2,2 s, LCP 2,8 s) |

Capturas de ejemplo:

![Informe Lighthouse móvil de Preferencias](lighthouse/mobile-preferencias-informe.png)
![Informe Lighthouse móvil de la pantalla Práctica](lighthouse/mobile-practica-informe.png)

### Qué se cambió para llegar ahí

| Cambio | Efecto | Archivo |
|---|---|---|
| **Code splitting** con `React.lazy` (recomendación 1 del Lab 13). La bienvenida y Mi ciudad van en el paquete inicial; las demás pantallas se descargan al entrar y se precargan en segundo plano cuando el navegador está libre. | JS inicial de **448 KB → 247 KB** (82 KB comprimido) | [`web/src/App.tsx`](../web/src/App.tsx) |
| **Skeleton screen** mientras llega cada pantalla, con `prefers-reduced-motion` respetado. | Sin pantalla en blanco al navegar | [`App.tsx`](../web/src/App.tsx), [`styles.css`](../web/src/styles.css) |
| **Compresión Brotli/gzip** y caché de un año para los archivos con hash, con `node:zlib` (sin dependencias nuevas). | Menos bytes en la primera carga; visitas repetidas sin descargas | [`server/estaticos.ts`](../server/estaticos.ts) |
| **Sin saltos de diseño (CLS):** en Salas, filas de esqueleto mientras llega la lista y “Unirme con código” arriba; en Práctica (celular), el mensaje del asistente reserva su lugar desde el inicio. | CLS móvil de Salas **0,221 → 0**; de Práctica **0,161 → 0** | [`Salas.tsx`](../web/src/screens/Salas.tsx), [`PracticeView.tsx`](../web/src/components/PracticeView.tsx) |
| **Contraste:** el código personal era ilegible en tema oscuro (1,19:1); las insignias bloqueadas usaban opacidad. | Accesibilidad **100** en todas | [`styles.css`](../web/src/styles.css) |
| **Menú ☰ en celular** (recomendación 2) y **botones apilados a todo el ancho** en pantallas angostas, con objetivos táctiles de 44 px (recomendación 3). | Una sola fila de barra en 375 px | [`App.tsx`](../web/src/App.tsx), [`styles.css`](../web/src/styles.css) |

## 5. Cómo verificar todo

```bash
npm install
npm test            # 122 pruebas (20 nuevas: algoritmos del sílabo y base de datos)
npm run typecheck
npm run dev         # http://localhost:5173  ·  BD: http://localhost:3001/api/db/estado
```

| Verificado | No verificado (pendiente) |
|---|---|
| Las 122 pruebas pasan, `typecheck` sin errores y `npm run build` funciona. | Celular real y Safari/Firefox: solo se probó Chrome con viewport emulado de 375 px. |
| En Chrome: los 8 algoritmos nuevos se resuelven y muestran el error; Cerrar sesión guarda y borra el dispositivo; se vuelve a entrar con el código y regresa el historial; `/api/db/estado` cuenta usuarios y sesiones. | Las puntuaciones de Lighthouse varían unos puntos entre corridas y equipos. Se midieron en `localhost`; un despliegue con HTTPS y latencia real puede dar otros valores. |
| Lighthouse en las 9 pantallas × 2 modos (tabla de arriba). | Las capturas de `docs/img/pc03` no incluyen los 8 algoritmos nuevos. |
