# Progreso: pantalla de partidos y registro de tiempo

Resumen de lo hecho hasta ahora en la feature `matches`, las decisiones tomadas y lo que falta.
Fecha de la última actualización: 2026-12-04.

Todos los comandos se ejecutan desde `app-control/` (ver `AGENTS.md` en la raíz del workspace).

## 1. Estado actual (resumen)

- La lista de partidos carga los partidos **y su historial de eventos** desde `TestJsonData/matches.json`.
- Cada partido muestra un icono y una etiqueta según su estado, y enlaza a su pantalla:
  convocatoria (programado), registro (en curso y descanso) o **informe** (finalizado).
- Desde la convocatoria se inicia el partido. La pantalla de **registro** permite: cronómetro y
  tiempo `mm:ss` por jugador, cambios de posición (solo en ese partido), descanso y 2ª parte,
  goles propios y del rival, tarjetas, marcador, **anular** goles, tarjetas y cambios de posición, y
  **finalizar** el partido (con confirmación; lleva al informe).
- El **informe** de un partido finalizado muestra marcador, duración, cronología (inicio, cambios
  "sale X, entra Y", goles, tarjetas, descanso y final) y un resumen de minutos por jugador. Se
  puede imprimir o guardar como PDF.
- Todo se guarda en `localStorage` como **eventos de solo añadir**; el tiempo no se guarda, se
  calcula desde ellos. Sobrevive a recargas.
- Verificado: `npx ng test --watch=false` (233 tests en 26 ficheros) y `npx ng build` (sin avisos).
  También probado en el navegador a 360 px: partido completo y el informe.

## 2. Datos de ejemplo: `TestJsonData/matches.json`

Carpeta `app-control/TestJsonData/`. Se sirve como asset (`angular.json` copia la carpeta) y
`MatchService` la lee con `GET TestJsonData/matches.json`, una sola vez para partidos y eventos.

Tablas (una clave por tabla):

| Tabla | Contenido |
|---|---|
| `cards` | Catálogo: 1 Amarilla, 2 Roja |
| `matches` | 5 partidos con `teamId` en vez del equipo anidado |
| `matchEvents` | 32 eventos de ejemplo, con la misma forma que los del registro (`type`, `timestamp` ISO en UTC) |

Se eliminaron `goals`, `matchCards` y `matchTimeRecords`: eran duplicados de los eventos.

| id | Fecha | Estado | Historia de ejemplo |
|---|---|---|---|
| 1 | 2026-03-15 | `finished` | 3-1, amarilla, cambio de posición, descanso y un gol anulado |
| 2 | 2026-03-22 | `finished` | 2-3, amarilla y roja |
| 3 | 2026-04-05 | `finished` | 1-1 sin incidencias |
| 4 | 2026-04-12 | `half_time` | un gol y un cambio de posición hasta el descanso |
| 5 | 2026-04-19 | `scheduled` | sin eventos (sirve para probar el flujo completo) |

Carga y mezcla (`MatchesStore`):
- Los eventos de ejemplo se mezclan con los guardados en el dispositivo por `partido:id`; si
  coinciden, **prevalece lo guardado**.
- A `localStorage` solo se guardan los eventos que registra el usuario, **no** los de ejemplo, así
  que abrir la app varias veces no duplica nada.
- Los ids nuevos se calculan como el máximo de todos los eventos cargados más 1, por lo que no
  chocan con los del JSON (el primero del usuario es el 33).
- `matchStates` guardado sigue ganando sobre el estado del JSON.
- Si el JSON no trae `matchEvents`, la carga funciona igual.
- `INITIAL_PLAYERS` se exporta de `players-store.ts` para validar el JSON en
  `queries/sample-data.spec.ts`, que comprueba ids únicos, jugadores existentes, anulaciones
  válidas, marcadores e informes de los partidos de ejemplo.
- Los `playerId` del JSON son `string`, igual que `Player.id`.

## 3. Modelos (`features/matches/domains/models/`)

- `Match`: `id`, `date` (ISO), `address`, `duration`, `team`, `state`.
  `state: 'scheduled' | 'in_progress' | 'half_time' | 'finished'`.
- `MatchEvent`: unión discriminada, todos con `id`, `matchId` y `timestamp` (ISO). Tipos:
  `start`, `half_time` (fin de la 1ª parte), `resume` (inicio de la 2ª), `end` (final),
  `position_change` (`playerId`, `fromPositionId`, `toPositionId`), `goal` (`playerId`),
  `opponent_goal`, `card` (`playerId`, `cardId`) y `void` (`targetEventId`; anula un gol, gol del
  rival, tarjeta o cambio de posición).
- `card.ts` define el catálogo `CARDS` (1 Amarilla, 2 Roja), igual que la tabla `cards` del JSON.
- **`MatchTimeRecord` ya no existe.** El tiempo jugado se calcula directamente desde los eventos.
- `Goal` y `MatchCard`: definidos pero **sin uso**. Los goles y las tarjetas se derivan de los
  eventos `goal` y `card`. Tienen `playerId` numérico y no encajan con `Player.id` (`string`).

**Incoherencia conocida:** `Player.id` es `string` (los de prueba son `'1'`..`'13'` y los nuevos
usan `crypto.randomUUID()`), mientras que `Goal.playerId` y `MatchCard.playerId` son `number`. Hay
que unificarlo cuando se use cada uno.

## 4. Dominio puro (sin Angular, con tests)

### Cálculo del tiempo (idea central)

`playedSeconds(player, matchId, events, now)` recorre los eventos **activos** (sin anulados) en
orden cronológico. Un jugador **cuenta tiempo** mientras el balón está en juego (desde `start` o
`resume` hasta `half_time` o `end`), su posición en el partido es de campo y no está expulsado.
No hay contadores ni registros de entrada/salida guardados, así que **anular un evento corrige el
tiempo por sí solo** (incluida una roja anulada, que recupera el tiempo sin contar el descanso).
Los eventos con la misma marca de tiempo se ordenan por `id`.

### Ficheros

| Fichero | Qué hace |
|---|---|
| `players/domains/group-by-position.ts` | `groupByPosition(players, positions)`: agrupa por posición, omite grupos vacíos y respeta el orden de entrada. |
| `players/domains/plays-on-field.ts` | `playsOnField(position)`: `false` para Suplente (7), Delegado (5) y Entrenador (6). |
| `matches/domains/constants.ts` | `CHANGEABLE_POSITION_IDS` = 1, 2, 3, 4, 7. |
| `matches/domains/rules/start-match.ts` | `startMatch`: solo desde `scheduled`; devuelve el partido `in_progress` y el evento `start`. |
| `matches/domains/rules/pause-resume.ts` | `pauseMatch` (solo `in_progress`), `resumeMatch` (solo `half_time`). |
| `matches/domains/rules/end-match.ts` | `endMatch`: desde `in_progress` o `half_time`; evento `end` y estado `finished`. No se puede deshacer. |
| `matches/domains/rules/change-position.ts` | `changePosition`: solo registra el evento. Rechaza expulsados, Delegado, Entrenador y cambios sin efecto. Se admite en juego y en el descanso. |
| `matches/domains/rules/record-events.ts` | `recordGoal`, `recordOpponentGoal`, `recordCard`. |
| `matches/domains/rules/void-event.ts` | `voidEvent`: anula un gol, gol del rival, tarjeta o cambio de posición, en juego y en el descanso. |
| `matches/domains/rules/guards.ts` | `assertState` y `findPlayer`. |
| `matches/domains/queries/active-events.ts` | `activeEvents`, `isVoided`, `latestActiveEvent`. Todas las consultas leen de aquí. |
| `matches/domains/queries/played-time.ts` | `playedSeconds` y `formatClock` (`mm:ss`, `75:03` pasada la hora). |
| `matches/domains/queries/position-in-match.ts` | `positionInMatch`: posición vigente en el partido (la de plantilla modificada por sus cambios activos). |
| `matches/domains/queries/player-status.ts` | `isExpelled`, `playerMatchStats`. |
| `matches/domains/queries/match-score.ts` | `matchScore`. |
| `matches/domains/queries/elapsed-time.ts` | `matchElapsedSeconds`: cronómetro sin contar el descanso; se congela al finalizar. |
| `matches/domains/queries/match-report.ts` | `buildMatchReport` (cronología, marcador, minutos por jugador) y `finalPosition`. |
| `matches/domains/testing/fixtures.ts` | Constructores de eventos y partidos para los tests (`ev.*`, `match()`, `player()`, `at()`, `iso()`). |

Organización de `matches/domains/`: `models/` (datos), `rules/` (cambian el partido y devuelven
eventos nuevos), `queries/` (leen los eventos; **no dependen de `rules/`**), `constants.ts` y
`testing/`. Las funciones puras viven en `domains/` y **no** en `services/`: `services/` es solo
para clases `@Injectable` con E/S (hoy `match-service.ts`), y `domains/` no puede importar Angular.

### Reglas

- **Pausa:** solo desde `in_progress`. **Reanudar:** solo desde `half_time`; los cambios hechos en
  el descanso se aplican aquí.
- **Gol:** solo en `in_progress`, de un jugador en el campo y no expulsado. **Gol del rival:** solo
  en `in_progress`.
- **Tarjeta:** en `in_progress` y `half_time`, a Portero, Defensa, Centrocampista, Delantero y
  Suplente. La **roja expulsa**: deja de contar y no puede volver ni cambiar de posición. Dos
  amarillas **no** generan roja automática.
- **Finalizar:** desde `in_progress` o `half_time`. Después ninguna regla admite cambios.
- **Anulación:** de `goal`, `opponent_goal`, `card` y `position_change`, en `in_progress` y
  `half_time`. No se puede anular lo ya anulado, una anulación, ni `start`, `half_time`, `resume`
  o `end`. El evento original **no se borra**: se añade un `void`.
- **Anular un cambio de posición:** solo el **último cambio activo del jugador**, y no si el jugador
  ha marcado o recibido tarjeta después (hay que anular antes esos eventos; si ya estaban
  anulados, sí se permite).

### Informe (`buildMatchReport`)

- Cronología de eventos activos ordenados, con el **minuto de partido sin contar el descanso**.
  Los eventos anulados no aparecen.
- **Sustituciones:** el modelo registra cambios individuales, no sustituciones. El informe
  **empareja** una salida (campo a suplente) y una entrada (suplente a campo) con menos de un
  minuto de diferencia y los muestra como "Cambio: sale X, entra Y". Es una **inferencia**: solo
  empareja si no hay ambigüedad (exactamente una salida y una entrada candidatas); si no, los
  muestra sueltos ("X pasa de Defensa a Suplente"). Un cambio entre posiciones de campo sale como
  "X pasa de Defensa a Delantero".
- Resumen de minutos de cada jugador con goles y tarjetas; no incluye Delegado ni Entrenador.

## 5. Persistencia

Carpeta `features/matches/data/`:

- `match-session-repository.ts`: contrato `abstract class MatchSessionRepository` con `load()` y
  `save()`, y la interfaz `MatchSession` = `{ matchStates, events }`. `matchStates` guarda los
  estados cambiados respecto al JSON, por `Match.id`.
- `local-storage-match-session-repository.ts`: implementación con la clave
  `appcontrol.match-session`. Si el JSON guardado está corrupto, registra el error y devuelve una
  sesión vacía. **Ignora el campo `timeRecords`** de versiones anteriores, así que lo guardado en
  un dispositivo con la versión antigua sigue valiendo (se conservan sus eventos).
- `in-memory-match-session-repository.ts`: versión en memoria para los tests.
- Se registra en `app/app.config.ts`. **Todo test que use `MatchesStore` debe proveer
  `MatchSessionRepository`** (por ejemplo, el repositorio en memoria), o falla con `NG0201`.

`MatchService` (`services/match-service.ts`): `getMatches()` y `getSampleEvents()` comparten una
sola lectura del JSON. **Los mocks de los tests deben ofrecer ambos métodos.**

`MatchesStore` (`state/matches-store.ts`):
- Carga partidos y eventos de ejemplo con `forkJoin`, y mezcla los eventos con los guardados.
- Expone `matches`, `status` y `events`.
- Métodos: `start`, `changePlayerPosition`, `pause`, `resume`, `end`, `recordGoal`,
  `recordOpponentGoal`, `recordCard` y `voidEvent`. Cada uno valida con el dominio, añade el evento,
  actualiza el estado del partido y guarda en el repositorio.
- Queda un método vacío `setPlayersWorking()` sin implementar (anterior a este trabajo).

## 6. Pantallas y rutas

Rutas en `app/app.routes.ts`, todas con carga diferida:

| Ruta | Componente | Qué hace |
|---|---|---|
| `/partidos` | `MatchesPage` | Lista, con búsqueda por fecha. Sin filtro, muestra los últimos 5. |
| `/partidos/nuevo` | `MatchCreatePage` | Alta de partido. |
| `/partidos/:id/convocatoria` | `MatchSquadPage` | Jugadores agrupados por posición y botón "Iniciar partido". |
| `/partidos/:id/registro` | `MatchRecordPage` | Registro del partido en curso o en descanso. |
| `/partidos/:id/informe` | `MatchReportPage` | Informe de un partido finalizado. |

### Lista (`matches-page`)

Icono y etiqueta por estado:

| Estado | Icono | Etiqueta | Elemento |
|---|---|---|---|
| `scheduled` | Play (botón verde) | Programado | Enlace a la convocatoria |
| `in_progress` | Punto rojo que parpadea | Registrando | Enlace a `/partidos/:id/registro` |
| `half_time` | Pausa naranja | Descanso | Enlace a `/partidos/:id/registro` |
| `finished` | Check verde | Finalizado | Enlace a `/partidos/:id/informe` |

- En los partidos `scheduled`, la fecha y la dirección son un enlace a la convocatoria.
- Los iconos son **ficheros SVG aparte** en `public/icons/match-state/`: `play.svg`,
  `recording.svg`, `pause.svg`, `finished.svg` y `bench.svg`.
  Se cargan con `mask-image` en CSS (variable `--state-icon`), así toman el color del texto.
  Las rutas son absolutas (`/icons/...`) y la app usa `<base href="/">`.
- El parpadeo se desactiva con `prefers-reduced-motion`.

### Convocatoria (`match-squad-page`)

- Orden de los grupos: Portero, Defensa, Centrocampista, Delantero, **Suplente**, Delegado,
  Entrenador. Es distinto del orden de `POSITIONS`, donde Suplente va al final.
- Iconos por jugador: punto rojo ("Registrando tiempo") para quien juega en el campo, banquillo
  ("En el banquillo") para suplentes y nada para Delegado y Entrenador.
- Si el partido no existe o no está `scheduled`, muestra un aviso y un enlace de vuelta.

### Registro (`match-record-page`)

Acepta partidos `in_progress` y `half_time`.

- **Marcador** "Nosotros – Rival" y **cronómetro** (sin contar el descanso), con la fase: "1ª parte",
  "Descanso" o "2ª parte".
- **Acciones:** "Fin 1ª parte" (pasa a "Empezar 2ª parte" en el descanso), **"Finalizar partido"**,
  Amarilla, Roja, Gol y Gol rival. En el descanso, Gol y Gol rival están desactivados; las
  tarjetas siguen activas.
- **Finalizar:** pide confirmación ("¿Finalizar el partido?", con aviso de que no se podrá corregir
  nada más). Al confirmar, finaliza y navega al informe. Se puede finalizar desde el descanso.
- **Panel de selección de jugador** (`role="dialog"`, no `<dialog>`): al pulsar Amarilla, Roja o
  Gol se abre con los jugadores elegibles. El gol solo ofrece a quienes están en el campo y no
  están expulsados. Tiene Cancelar y se cierra con Escape; el foco vuelve al botón.
- **Anular:** las insignias de gol, amarilla y roja de la fila son **botones**. Al pulsarlas se
  abre una confirmación ("¿Anular el último gol de X?") que anula el **último** evento de ese
  tipo de ese jugador. El gol del rival se anula con el botón "Anular" junto a su marcador, que
  solo aparece si hay goles. La confirmación es un `role="alertdialog"` con Anular y Cancelar, y
  se cierra con Escape. Para corregir **a quién** se anotó algo: anular y anotar de nuevo.
- **Deshacer cambio:** junto al selector de posición, un botón "Deshacer cambio" que solo aparece
  si el jugador tiene un cambio activo. Si las reglas lo rechazan (por ejemplo, el jugador marcó
  después), se muestra el motivo en un aviso (`.action-error`) y no cambia nada.
- **Listado de jugadores**, agrupado por la **posición en el partido** (Portero, Defensa,
  Centrocampista, Delantero, Suplente, Delegado, Entrenador). Cada fila muestra insignias de goles
  (balón con `×N`), tarjetas amarillas y roja ("Expulsado"), el tiempo `mm:ss` y un `<select>` de
  posición. Delegado y Entrenador no tienen tiempo ni selector. Un expulsado conserva el tiempo
  hasta la roja y pierde el selector.
- Un signal `now` se actualiza cada segundo con `setInterval`, que se limpia al destruir el
  componente. Los tiempos se recalculan desde los eventos en cada tick.
- Si el partido no existe o no está en juego (por ejemplo, finalizado), muestra un aviso. Si está
  en juego pero no tiene evento `start`, muestra "Este partido figura en curso, pero no tiene
  registro de inicio."
- Iconos en `public/icons/match-state/`: `yellow-card.svg`, `red-card.svg` y `goal.svg`.
- El CSS está **justo bajo el aviso de 4 kB** del build. Al añadir estilos hay que reutilizar
  reglas o, mejor, sacar bloques a un componente propio (por ejemplo, el panel de selección).

### Informe (`match-report-page`)

Solo para partidos `finished`; si no, avisa y enlaza de vuelta a `/partidos`.

- Cabecera con fecha y lugar, **marcador final** y duración (sin contar el descanso).
- **Cronología** con el minuto de partido de cada evento y **Minutos jugados**: cada jugador con su
  posición inicial, minutos `mm:ss`, goles y tarjetas. Pensado para 360 px (una fila por jugador).
- Botón **"Imprimir / PDF"** que llama a `window.print()`. Los estilos `@media print` ocultan la
  cabecera, la barra inferior, el enlace de volver y el botón; viven en `shell.css` (la regla
  global en `styles.css` no llegaba a `.bottom-nav` por la encapsulación de estilos del Shell).
- Se llega desde la lista (partidos finalizados) y al finalizar un partido.

## 7. Cómo probarlo a mano

1. `npx ng serve` y abrir `http://localhost:4200/partidos`.
2. Los partidos 1 a 3 (finalizados) enlazan a su informe; el 4 (descanso) al registro.
3. Para el flujo completo: pulsar el partido del 19/04/2026 (`scheduled`), "Iniciar partido",
   registrar goles, tarjetas y cambios, "Fin 1ª parte" y "Empezar 2ª parte", y "Finalizar partido".
   Se abre el informe en `/partidos/5/informe`.
4. Para volver a probar desde cero: borrar `appcontrol.match-session` del `localStorage`
   (DevTools, pestaña Application). Los eventos de ejemplo del JSON no se ven afectados.

## 8. Problemas encontrados y cómo se resolvieron

- **"No veo el tiempo de juego":** el partido 1 se había puesto en `in_progress` en el JSON sin
  haberlo iniciado desde la app. Sin evento de inicio ni entradas, todo se quedaba en `00:00`.
  Se devolvió a `finished` y se añadió el aviso de la pantalla de registro.
- **Tests con `NG0201` (`MatchSessionRepository` sin proveedor):** al hacer `MatchesStore`
  dependiente del repositorio, hubo que proveerlo en cada spec que lo use.
- **Tests de jugadores desactualizados:** `INITIAL_PLAYERS` pasó a tener 13 jugadores (dos
  suplentes, ids 12 y 13). Se actualizaron `players-page.spec.ts` y `player-create-page.spec.ts`.
- **Prettier sobre todo `src/app`:** reformateó ficheros ajenos a este trabajo y se restauraron
  con `git checkout`. Usar `npx prettier --write` solo sobre los ficheros tocados.
- **Specs truncados al crearlos con `heredoc`:** en ficheros largos de bash, el contenido se
  cortaba. Para ficheros largos, usar la herramienta de escritura de ficheros.
- **`RouterTestingHarness`:** solo admite un harness por test. Reutilizarlo con `harness ??=`.
- **`--include` de Vitest:** usar patrones `*.spec.ts`. Con `src/.../domains/**` trata también
  los ficheros que no son tests y falla con "No test suite found".
- **Presupuesto de CSS:** el componente de registro superó el aviso de 4 kB por 128 bytes. Se
  resolvió agrupando reglas repetidas (`.scoreboard, .player`).
- **Aviso de CSS tras añadir la anulación:** el componente subió a 4,47 kB. Se recortó agrupando
  reglas, pero una unión de selectores mal hecha quitó el color a los iconos de tarjeta de los
  botones y los dejó verdes y de 36 px; se detectó midiendo estilos en el navegador, no con los
  tests. Tras agrupar selectores, **comprobar el aspecto real**.
- **Overlay de error del servidor de desarrollo:** `ng serve` mostró un error de import antiguo
  tras la reorganización de carpetas y bloqueó los clics. Recargar la página lo quita.
- **Refactor del tiempo (fase 1):** se eliminó la tabla de registros de entrada y salida y el tiempo
  pasó a calcularse desde los eventos. La comprobación fue que **los tests migrados con las mismas
  aserciones siguieran en verde**. Se escribió primero `playedSeconds` con su spec, y después se
  migró regla a regla.
- **`replace` de Python que no encuentra su ancla:** el cambio de `app.routes.ts` no se aplicó y
  falló en silencio (la ruta del informe no existía). Comprobar siempre con `grep` que el cambio
  está, no suponerlo.
- **Spec que borré sin querer:** un `rm` de ficheros temporales eliminó también la cola de un spec
  recién escrito. Los ficheros temporales deben tener un nombre que no coincida con ficheros reales.
- **`trainings-page.html` roto por trabajo en curso del usuario:** un comentario `/* */` dentro de
  una etiqueta `<input>` impedía compilar los tests y el build. Con su permiso se movió a un
  comentario HTML y no se tocó nada más de ese fichero.
- **Importar el JSON de ejemplo en un test:** `?raw` devuelve un objeto con este bundler y `fetch`
  apunta a otro servidor. Funciona activar `"resolveJsonModule": true` en `tsconfig.spec.json` e
  importar el JSON directamente (`sample-data.spec.ts`).
- **Estilos de impresión:** la regla `@media print` global no ocultaba `.bottom-nav` por la
  encapsulación de estilos del componente Shell. Se movió a `shell.css` y se comprobó con
  `emulateMedia('print')`.
- **Refactor del tiempo (fase 1):** se eliminó la tabla de registros de entrada y salida y el tiempo
  pasó a calcularse desde los eventos. La comprobación fue que **los tests migrados con las mismas
  aserciones siguieran en verde**. Se escribió primero `playedSeconds` con su spec, y después se
  migró regla a regla.
- **`replace` de Python que no encuentra su ancla:** el cambio de `app.routes.ts` no se aplicó y
  falló en silencio (la ruta del informe no existía). Comprobar siempre con `grep` que el cambio
  está, no suponerlo.
- **Spec que borré sin querer:** un `rm` de ficheros temporales eliminó también la cola de un spec
  recién escrito. Los temporales deben tener un nombre que no coincida con ficheros reales.
- **`trainings-page.html` roto por trabajo en curso del usuario:** un comentario `/* */` dentro de
  una etiqueta `<input>` impedía compilar los tests y el build. Con su permiso se movió a un
  comentario HTML y no se tocó nada más de ese fichero.
- **Importar el JSON de ejemplo en un test:** `?raw` devuelve un objeto con este bundler y `fetch`
  apunta a otro servidor. Funciona activar `"resolveJsonModule": true` en `tsconfig.spec.json` e
  importar el JSON directamente (`sample-data.spec.ts`).
- **Estilos de impresión:** la regla `@media print` global no ocultaba `.bottom-nav` por la
  encapsulación de estilos del componente Shell. Se movió a `shell.css` y se comprobó con
  `emulateMedia('print')`.
- **Cronómetro "parado" en la prueba real:** una lectura justo tras reanudar mostró el mismo
  valor, pero la siguiente ya avanzaba con normalidad (ver tiempos del 2026-12-03). No se
  confirmó la causa. Si vuelve a verse, sospechar del `setInterval` en una pestaña en segundo plano.

## 9. Estado de git (pendiente de decidir)

- `app-control/` tiene su propio `.git`; `AppControl/` tiene otro sin commits. **No se ha hecho
  ningún commit.** Preguntar antes de commitear qué repo es el definitivo.
- Modificados antes de este trabajo y sin tocar por nosotros: `angular.json` (copia de
  `TestJsonData`) y parte de `players` (campo `state` de `Player`, `INITIAL_PLAYERS`, que ahora
  además se exporta).
- Modificados en este trabajo: `app.config.ts`, `app.routes.ts`, `shell.css` (estilos de
  impresión), `tsconfig.spec.json` (`resolveJsonModule`), la lista de partidos y dos specs de
  `players` (cuentan 13 jugadores y el orden de los grupos).
- **Trabajo de otra persona en curso, no tocar:** `features/trainings/` (`trainings-page` modificada
  y `trainings-creation-page` nueva). Solo se corrigió un comentario `/* */` que rompía la
  compilación de `trainings-page.html`.
- Sin seguimiento (nuevos): `TestJsonData/`, `public/icons/match-state/`, `docs/`, y las carpetas
  nuevas de `matches`, `teams/domains` y `players/domains`.

## 10. Pendiente: siguientes pasos

Hecho hasta ahora: iniciar, descanso y 2ª parte, finalizar, cambios de posición, goles propios y
del rival, tarjetas, marcador, anular goles, tarjetas y cambios, carga de datos de ejemplo desde el
JSON e informe del partido (imprimible). Lo que queda, por orden aproximado:

1. **Más detalle en el informe:** minuto de cada gol por marcador parcial, y mostrar los eventos
   anulados (hoy se ocultan). Exportar a CSV si se necesita.
2. **Dos amarillas = roja:** hoy no es automático.
3. **Tarjetas a Delegado y Entrenador:** hoy no se admiten.
4. **Partido en curso de ejemplo en el JSON** (hoy el 4 está en descanso y el 5 sin iniciar).
5. **Sustituciones como evento propio:** hoy el informe las infiere emparejando cambios de
   posición consecutivos. Un botón "Cambio" con quien sale y quien entra evitaría la inferencia.
6. **Unificar ids de jugador** (`string` o `number`) entre `Player`, `Goal` y `MatchCard`
   (los modelos `Goal` y `MatchCard` siguen sin usarse).
7. **Ids de eventos:** `AGENTS.md` pide UUID generados en el cliente; hoy son `number`
   incrementales por decisión del usuario. Pueden chocar al sincronizar sin conexión.
8. **Backend y sincronización:** `app-controlBack/` sigue vacío. Hay que elegir lenguaje (Node,
   Python o C#), con PostgreSQL, y decidir cómo sincronizar tras jugar sin conexión.
9. **Offline de los iconos:** los `.svg` se cachean con `installMode: lazy`, o sea, solo tras
   verlos con conexión. Si deben estar disponibles desde el primer arranque, pasar ese grupo a
   `prefetch` en `ngsw-config.json`.
10. **Reabrir un partido finalizado:** hoy no se puede; finalizar es definitivo.
11. **CSS del registro:** sacar el panel de selección a su propio componente para recuperar margen
    bajo el presupuesto de 4 kB.
12. **Resto de pantallas:** entrenamientos (en curso), estadísticas, login con equipo por dato, y
    plantillas de partido (`match-templates`).

## 11. Convenciones recordadas

- Código y nombres en inglés; textos de la interfaz en castellano.
- Componentes standalone, sin sufijo `.component`, selector con prefijo `app`.
- Los componentes no inyectan `HttpClient`; se usan contratos `abstract class`.
- `domain/` no importa Angular. La carpeta de jugadores se llama `domains/`.
- CSS por componente por debajo de 8 kB, o `ng build` falla.
- Formato con `npx prettier --write <archivos>` (100 columnas, comillas simples).
