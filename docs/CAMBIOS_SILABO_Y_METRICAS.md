# AlgoCity · Observaciones de la entrega final

CC451-A Interacción Humano-Computador · UNI 2026-II
Rama de trabajo: `entrega-silabo` (creada desde `main`, commit `6385c09`).

Este documento atiende las cuatro observaciones de la revisión de la entrega final:

| Observación | Qué se hizo | Sección |
|---|---|---|
| Añadir **Cerrar sesión** | **Login clásico con usuario y contraseña** (crear cuenta, iniciar sesión, cambiar contraseña). **Cerrar sesión** está en la barra (o en el menú ☰ del celular) y en **Mi perfil**; antes de salir guarda el progreso en el servidor. | [1](#1-cuentas-iniciar-y-cerrar-sesión) |
| Verificar que **los datos se guarden** (BD, en observación) | Base de datos **SQLite** en el servidor con cuentas (contraseñas cifradas con scrypt), perfiles y sesiones de práctica. Cada cambio del perfil se sube solo; el progreso sobrevive a cerrar sesión, borrar el navegador, cambiar de equipo o reiniciar el servidor. | [2](#2-base-de-datos) |
| Agregar algoritmos del **sílabo de Fundamentos / Algoritmos 1** | **8 algoritmos nuevos** (17 en total) y **20 ejercicios nuevos** (39 en total), agrupados por familia en el catálogo. | [3](#3-algoritmos-del-sílabo) |
| **Lighthouse**: Performance ≥ 80 | Code splitting, compresión Brotli/gzip, caché de archivos con hash y correcciones de diseño. **Las 9 pantallas quedan entre 99 y 100 en Desktop y entre 92 y 97 en Mobile** en Performance, con **100 en Accesibilidad y en Buenas prácticas**. | [4](#4-métricas-lighthouse) |

---

## 1. Cuentas: iniciar y cerrar sesión

### Crear cuenta e iniciar sesión

La bienvenida tiene dos pestañas: **Iniciar sesión** y **Crear cuenta**.

| Pestaña | Campos |
|---|---|
| **Crear cuenta** | Nombre, rol (estudiante o docente), **usuario**, **contraseña** y **repetir contraseña** |
| **Iniciar sesión** | **Usuario** y **contraseña** |

**Reglas** (se comprueban en el navegador y otra vez en el servidor):

| Campo | Regla |
|---|---|
| Usuario | 3 a 20 caracteres: minúsculas, números, punto, guion o guion bajo (por ejemplo `ana.quispe`). No distingue mayúsculas. |
| Contraseña | Al menos 8 caracteres, con al menos una letra y un número. |

**Errores:**
- Cada error se muestra **debajo de su campo**, que queda marcado en rojo (`aria-invalid`).
- El foco va al primer campo con error. El mensaje se lee en lectores de pantalla.
- Si el usuario o la contraseña no coinciden, el mensaje es siempre el mismo: **“Usuario o contraseña incorrectos.”** Así no se revela qué usuarios existen.

**Otras ayudas del formulario:**
- Casilla **Mostrar contraseña**.
- `autocomplete` correcto (`username`, `current-password`, `new-password`), para que el gestor de contraseñas del navegador funcione.
- Campos de 44 px de alto.

### Cerrar sesión y Mi cuenta

- **Cerrar sesión** está en la barra superior (en celular, dentro del menú **☰ Menú**) y en **Mi perfil → Mi cuenta**. Al cerrar sesión:
  1. Sube a la base de datos los cambios pendientes.
  2. Invalida la sesión en el servidor.
  3. Borra el perfil de este dispositivo y vuelve a la bienvenida.
- Si no hay conexión, avisa y ofrece **Reintentar** o **Salir sin guardar**. Nunca borra progreso sin preguntar.
- **Mi perfil → Mi cuenta** muestra el usuario y el estado de la copia (“Guardado en el servidor a las 10:42”), con los botones **Guardar ahora**, **Cambiar contraseña** y **Cerrar sesión**.
- **Cambiar contraseña** pide la actual y cierra las sesiones abiertas en otros dispositivos.
- **Borrar mis datos** borra la cuenta completa del servidor.

### Casos especiales

| Caso | Qué pasa |
|---|---|
| Se entra a una **sala por enlace** sin sesión | Se entra como invitado. Su perfil vive solo en el dispositivo, y **Mi cuenta** ofrece crear la cuenta en ese momento **sin perder el progreso**. |
| La **sesión venció** (30 días) | **Mi cuenta** pide solo la contraseña y conserva lo hecho en el dispositivo. |
| **Perfiles simulados** (demostración) | No se guardan en el servidor. |

### Seguridad

| Medida | Detalle |
|---|---|
| **Contraseñas cifradas** | scrypt (`node:crypto`), sal aleatoria de 16 bytes y comparación en tiempo constante. En la base de datos solo queda `scrypt$16384$8$1$<sal>$<hash>`; la contraseña nunca se guarda ni viaja de vuelta al navegador. |
| **Sesión** | Token aleatorio de 32 bytes, enviado como `Authorization: Bearer`. El servidor guarda solo su hash SHA-256. Dura 30 días; cerrar sesión o cambiar la contraseña lo invalida. |
| **Contra quien prueba contraseñas** | Tras 5 intentos fallidos con un usuario, se bloquea 1 minuto (luego 2, 4… hasta 15). Por IP el límite es 20, porque en un aula muchos comparten la misma IP. |
| **Usuario inexistente** | Se comprueba igual una contraseña ficticia: la respuesta tarda lo mismo y no revela si el usuario existe. |
| **Autorización** | Solo el dueño de la sesión puede leer, guardar o borrar su perfil (`401` sin sesión; `400` si intenta escribir el perfil de otro). |

> **Alcance:** no hay recuperación de contraseña por correo, porque la app no pide correo. Si un estudiante la olvida, puede crear otra cuenta. Si se quisiera, se puede agregar después con un correo opcional.

| Archivo | Cambio |
|---|---|
| [`server/cuentas.ts`](../server/cuentas.ts) | **Nuevo.** Rutas de cuentas: crear, iniciar y cerrar sesión, perfil y cambiar contraseña. |
| [`server/claves.ts`](../server/claves.ts) | **Nuevo.** Cifrado scrypt y freno de intentos. |
| [`web/src/components/Sesion.tsx`](../web/src/components/Sesion.tsx) | **Nuevo.** Formulario de cuenta, diálogos “¿Cerrar sesión?” y “Cambiar contraseña”, estado de guardado. |
| [`web/src/state/sync.ts`](../web/src/state/sync.ts) | **Nuevo.** Llamadas a la API de cuentas y token de sesión. |
| [`web/src/state/store.tsx`](../web/src/state/store.tsx) | Sesión iniciada, sincronización automática (1 s después de cada cambio y al recuperar la conexión), `entrar`, `salir` y `guardarAhora()`. |
| [`web/src/App.tsx`](../web/src/App.tsx) | Botón Cerrar sesión y menú ☰ en celular. |
| [`web/src/screens/Bienvenida.tsx`](../web/src/screens/Bienvenida.tsx), [`Perfil.tsx`](../web/src/screens/Perfil.tsx) | Pestañas de acceso; sección Mi cuenta. |

## 2. Base de datos

- **Motor:**
  - **SQLite**, incluido en Node (`node:sqlite`, Node 22.5 o superior). No necesita instalar nada.
  - Con un Node más antiguo, guarda lo mismo en un **archivo JSON con escritura atómica**.
- **Archivo:** `data/db/algocity-cuentas.sqlite` (ignorado por git). Otra carpeta con la variable `DB_DIR`.
- **Tablas:**

  | Tabla | Columnas |
  |---|---|
  | `usuarios` | id, usuario (único), hash de la contraseña, nombre, rol, fechas |
  | `perfiles` | el perfil completo en JSON |
  | `sesiones` | una fila por ejercicio: algoritmo, pasos, errores, pistas, duración, nota |
  | `accesos` | hash del token, usuario, fecha |

  Borrar un usuario borra en cascada su perfil, sus sesiones y sus accesos.
- **API:**

  | Ruta | Para qué |
  |---|---|
  | `POST /api/cuentas` | Crear cuenta |
  | `POST /api/sesion` | Iniciar sesión |
  | `DELETE /api/sesion` | Cerrar sesión |
  | `GET /api/perfil`, `PUT /api/perfil`, `DELETE /api/perfil` | Leer, guardar o borrar el perfil (con sesión) |
  | `PUT /api/cuenta/clave` | Cambiar contraseña |
  | `GET /api/db/estado` | Revisar la BD: motor, archivo, número de usuarios, sesiones y accesos, última escritura |

- **Validación:** el servidor no confía en lo que llega. Revisa la forma del perfil, el tamaño (máx. 1 MB), el usuario, la contraseña y que el perfil sea del dueño de la sesión.

### Cómo verificar que los datos se guardan

1. `npm run dev` y, en la bienvenida, **Crear cuenta** (por ejemplo, usuario `ana.quispe`).
2. Termina un ejercicio (por ejemplo **Torres de Hanói → Mudanza de tres pisos**).
3. Abre `http://localhost:3001/api/db/estado`: aparece `"usuarios": 1, "sesiones": 1, "accesos": 1`.
4. Pulsa **Cerrar sesión → Guardar y cerrar sesión**. En `/api/db/estado`, `accesos` vuelve a 0.
5. Detén el servidor (`Ctrl+C`) y vuelve a iniciarlo.
6. **Iniciar sesión** con el mismo usuario y contraseña. Vuelven el nombre, la ciudad con su edificio y el historial.

Se verificó así en Chrome: se creó una cuenta, se cambió el nombre, se cerró sesión, se probó una contraseña equivocada (rechazada) y luego la correcta, y el nombre cambiado volvió desde el servidor. En la base de datos la contraseña aparece solo como hash `scrypt$…`.

Las pruebas automáticas de [`tests/db.test.ts`](../tests/db.test.ts) comprueban, con SQLite y con el respaldo JSON:
- guardar, cerrar, reabrir y recuperar;
- tokens y cambio de contraseña;
- el flujo HTTP completo, incluido el bloqueo tras 5 contraseñas equivocadas.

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
- **Pantallas:** las 9 —bienvenida, preferencias, inicio (Mi ciudad), catálogo, práctica, resumen, salas, sala y perfil—, en **carga en frío** (sin caché). El script crea una cuenta de prueba, mide cada pantalla con la sesión iniciada y al final la borra.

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
| Bienvenida | **99** | 100 | 100 | **97** | 100 | 100 | 2,0 s / 2,1 s |
| Preferencias | **100** | 100 | 100 | **94** | 100 | 100 | 1,9 s / 2,6 s |
| Mi ciudad | **100** | 100 | 100 | **96** | 100 | 100 | 2,2 s / 2,4 s |
| Catálogo | **100** | 100 | 100 | **94** | 100 | 100 | 2,2 s / 2,7 s |
| Práctica | **100** | 100 | 100 | **92** | 100 | 100 | 2,4 s / 3,0 s |
| Resumen | **100** | 100 | 100 | **93** | 100 | 100 | 2,2 s / 2,8 s |
| Salas | **100** | 100 | 100 | **93** | 100 | 100 | 2,3 s / 2,8 s |
| Sala | **100** | 100 | 100 | **92** | 100 | 100 | 2,3 s / 2,9 s |
| Mi perfil | **100** | 100 | 100 | **94** | 100 | 100 | 2,2 s / 2,6 s |

**Comparación con el Lab 13 (pantalla Preferencias):**

| Modo | Lab 13 | Ahora |
|---|---|---|
| Desktop | 76 | **100** |
| Mobile | 57 (FCP 8,6 s, LCP 15,6 s) | **94** (FCP 1,9 s, LCP 2,6 s) |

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
| **Contraste:** un texto en ámbar era ilegible en tema oscuro (1,19:1); las insignias bloqueadas usaban opacidad. | Accesibilidad **100** en todas | [`styles.css`](../web/src/styles.css) |
| **Sin “forced reflow”:** la lista de mensajes del asistente y el chat de la sala leían `scrollHeight` en cada render, lo que obligaba a recalcular el diseño de toda la página. Ahora solo bajan al último mensaje cuando llega uno nuevo. | TBT móvil de Sala **510 → 60 ms** | [`PracticeView.tsx`](../web/src/components/PracticeView.tsx), [`Sala.tsx`](../web/src/screens/Sala.tsx) |
| **Salas por WebSocket directo**, con respaldo de sondeo HTTP si la red no lo permite: se evitan las idas y vueltas iniciales. La **precarga** de las otras pantallas espera a que la página termine de cargar. Los archivos se **comprimen al arrancar** el servidor. | Performance móvil de Sala **77–84 → 92** | [`socket.ts`](../web/src/net/socket.ts), [`App.tsx`](../web/src/App.tsx), [`estaticos.ts`](../server/estaticos.ts) |
| **Menú ☰ en celular** (recomendación 2) y **botones apilados a todo el ancho** en pantallas angostas, con objetivos táctiles de 44 px (recomendación 3). | Una sola fila de barra en 375 px | [`App.tsx`](../web/src/App.tsx), [`styles.css`](../web/src/styles.css) |

## 5. Cómo verificar todo

```bash
npm install
npm test            # 125 pruebas (23 nuevas: algoritmos del sílabo, base de datos y cuentas)
npm run typecheck
npm run dev         # http://localhost:5173  ·  BD: http://localhost:3001/api/db/estado
```

| Verificado | No verificado (pendiente) |
|---|---|
| Las 125 pruebas pasan, `typecheck` sin errores y `npm run build` funciona. | Celular real y Safari/Firefox: solo se probó Chrome con viewport emulado de 375 px. |
| En Chrome: los 8 algoritmos nuevos se resuelven y muestran el error; crear cuenta, cerrar sesión, contraseña equivocada (rechazada) y volver a entrar con el progreso guardado; contraseña cifrada en la BD; la sala conecta por WebSocket. | Las puntuaciones de Lighthouse varían unos puntos entre corridas y equipos. Se midieron en `localhost`; un despliegue con HTTPS y latencia real puede dar otros valores. |
| Lighthouse en las 9 pantallas × 2 modos (tabla de arriba). | Las capturas de `docs/img/pc03` no incluyen los 8 algoritmos nuevos. |
