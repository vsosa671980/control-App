# Progreso: pantalla de partidos y registro de tiempo

Resumen de lo hecho hasta ahora en la feature `matches`, las decisiones tomadas y lo que falta.
Fecha de la última actualización: 2026-12-02.

Todos los comandos se ejecutan desde `app-control/` (ver `AGENTS.md` en la raíz del workspace).

## 1. Estado actual (resumen)

- La lista de partidos carga datos de ejemplo desde `TestJsonData/matches.json`.
- Cada partido muestra un icono y una etiqueta según su estado.
- Pulsar un partido planificado abre la **convocatoria** (jugadores agrupados por posición).
- Desde la convocatoria se puede **iniciar el partido**. Eso abre la pantalla de **registro**, con
  el cronómetro del partido y el **tiempo de juego de cada jugador** en `mm:ss`.
- El registro se guarda en `localStorage` y sobrevive a recargas.
- Verificado: `npx ng test --watch=false` (49 tests pasan) y `npx ng build` (compila).
  También se probó el flujo real en el navegador con el partido 5.

## 2. Datos de ejemplo: `TestJsonData/matches.json`

Carpeta `app-control/TestJsonData/`. Se sirve como asset (`angular.json` copia la carpeta) y el
servicio lo lee con `GET TestJsonData/matches.json`.

Estructura relacional, una clave por tabla:

| Tabla | Contenido |
|---|---|
| `cards` | Catálogo: 1 Amarilla, 2 Roja |
| `matches` | 5 partidos con `teamId` en vez del equipo anidado |
| `matchEvents` | 7 eventos, uno por gol |
| `goals` | 7 goles, cada uno apunta a un evento por `eventId` |
| `matchCards` | 3 tarjetas de los partidos 1 y 2 |
| `matchTimeRecords` | 62 entradas y salidas de jugadores, con `timestamp` ISO |

Estados actuales de los partidos de ejemplo:

| id | Fecha | Estado |
|---|---|---|
| 1 | 2026-03-15 | `finished` |
| 2 | 2026-03-22 | `finished` |
| 3 | 2026-04-05 | `finished` |
| 4 | 2026-04-12 | `half_time` |
| 5 | 2026-04-19 | `scheduled` |

Decisiones:
- **Todos los ids son `number`**, también `playerId` en las tablas del JSON.
- El servicio (`MatchService`) solo lee `matches`. Las demás tablas todavía no se usan en la app.
- `matches.json` **no** incluye ningún partido `in_progress` con eventos. Los eventos y registros
  de un partido en curso solo viven en `localStorage`. Por eso un partido puesto a mano como
  `in_progress` en el JSON se queda sin cronómetro (ver sección 8).

## 3. Modelos (`features/matches/domains/models/`)

- `Match`: `id`, `date` (ISO), `address`, `duration`, `team`, `state`.
  `state: 'scheduled' | 'in_progress' | 'half_time' | 'finished'`.
- `MatchEvent`: `id`, `matchId`, `type: 'start'`, `timestamp` (ISO). **Por ahora solo existe el
  tipo `start`.** Los demás tipos se añaden al implementarlos.
- `MatchTimeRecord`: `id`, `matchId`, `playerId` (`string`), `isEntry`, `timestamp` (ISO).
- `Goal`, `MatchCard`, `Card`: definidos pero aún sin uso.

**Incoherencia conocida:** `Player.id` es `string` (los de prueba son `'1'`..`'13'` y los nuevos
usan `crypto.randomUUID()`), así que `MatchTimeRecord.playerId` es `string`. En `Goal.playerId` y
`MatchCard.playerId` el tipo es `number`. Hay que unificarlo cuando se use cada uno.

## 4. Dominio puro (sin Angular, con tests)

| Fichero | Qué hace |
|---|---|
| `players/domains/group-by-position.ts` | `groupByPosition(players, positions)`: agrupa por posición, omite grupos vacíos y **respeta el orden de entrada** dentro del grupo (no ordena por dorsal). |
| `players/domains/plays-on-field.ts` | `playsOnField(position)`: `false` para Suplente (7), Delegado (5) y Entrenador (6). |
| `matches/domains/start-match.ts` | `startMatch(match, now, nextId)`: solo acepta `scheduled`; devuelve el partido `in_progress`, el evento `start` y una entrada por cada jugador que empieza en el campo, todos con el mismo timestamp. |
| `matches/domains/played-time.ts` | `playedSeconds(records, matchId, playerId, now)` suma tramos de entrada a salida; un tramo abierto cuenta hasta `now`. `formatClock(seconds)` devuelve `mm:ss` (`75:03` pasada la hora). |

Regla clave de `AGENTS.md`: el tiempo jugado **no se guarda como contador**, se calcula desde
eventos con marca de tiempo. Así sobrevive al bloqueo del móvil.

## 5. Persistencia

Carpeta `features/matches/data/`:

- `match-session-repository.ts`: contrato `abstract class MatchSessionRepository` con `load()` y
  `save()`, y la interfaz `MatchSession` = `{ matchStates, events, timeRecords }`.
  `matchStates` guarda solo los estados que han cambiado respecto al JSON, por `Match.id`.
- `local-storage-match-session-repository.ts`: implementación con la clave
  `appcontrol.match-session`. Si el JSON guardado está corrupto, registra el error y devuelve una
  sesión vacía.
- `in-memory-match-session-repository.ts`: versión en memoria para los tests.
- Se registra en `app/app.config.ts`:
  `{ provide: MatchSessionRepository, useClass: LocalStorageMatchSessionRepository }`.
  **Todo test que use `MatchesStore` debe proveer `MatchSessionRepository`** (por ejemplo con el
  repositorio en memoria), o falla con `NG0201`.

`MatchesStore` (`state/matches-store.ts`):
- Carga los partidos del JSON y aplica encima los estados guardados.
- Expone `matches`, `status`, `events` y `timeRecords`.
- `start(matchId, now?)` inicia el partido con `startMatch`, actualiza las señales y guarda.
  Calcula el siguiente id como el máximo existente más 1.
- Queda un método vacío `setPlayersWorking()` sin implementar (anterior a este trabajo).

## 6. Pantallas y rutas

Rutas en `app/app.routes.ts`, todas con carga diferida:

| Ruta | Componente | Qué hace |
|---|---|---|
| `/partidos` | `MatchesPage` | Lista, con búsqueda por fecha. Sin filtro, muestra los últimos 5. |
| `/partidos/nuevo` | `MatchCreatePage` | Alta de partido. |
| `/partidos/:id/convocatoria` | `MatchSquadPage` | Jugadores agrupados por posición y botón "Iniciar partido". |
| `/partidos/:id/registro` | `MatchRecordPage` | Cronómetro del partido y tiempo de juego por jugador. |

### Lista (`matches-page`)

Icono y etiqueta por estado:

| Estado | Icono | Etiqueta | Elemento |
|---|---|---|---|
| `scheduled` | Play (botón verde) | Programado | Enlace a la convocatoria |
| `in_progress` | Punto rojo que parpadea | Registrando | Enlace a `/partidos/:id/registro` |
| `half_time` | Pausa naranja | Descanso | Informativo |
| `finished` | Check verde | Finalizado | Informativo |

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

- Cronómetro del partido desde el evento `start`, y tiempo `mm:ss` al lado de cada jugador.
- Titulares y suplentes muestran tiempo (los suplentes en `00:00` hasta que entren).
  Delegado y Entrenador no muestran tiempo.
- Un signal `now` se actualiza cada segundo con `setInterval`, que se limpia al destruir el
  componente. Los tiempos se recalculan desde los registros en cada tick.
- `aria-label` por jugador ("Tiempo de juego: 1 minutos 5 segundos"), sin `aria-live`.
- Si el partido no existe o no está `in_progress`, muestra un aviso. Si está `in_progress` pero no
  tiene evento `start`, muestra "Este partido figura en curso, pero no tiene registro de inicio."

## 7. Cómo probarlo a mano

1. `npx ng serve` y abrir `http://localhost:4200/partidos`.
2. Pulsar el partido del 19/04/2026 (`scheduled`) y luego "Iniciar partido".
3. En `/partidos/5/registro`, el cronómetro y los tiempos avanzan. Recargar no los reinicia.
4. Para volver a probar desde cero: borrar `appcontrol.match-session` del `localStorage`
   (DevTools, pestaña Application).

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

## 9. Estado de git (pendiente de decidir)

- `app-control/` tiene su propio `.git`; `AppControl/` tiene otro sin commits. **No se ha hecho
  ningún commit.** Preguntar antes de commitear qué repo es el definitivo.
- Modificados antes de este trabajo y sin tocar por nosotros: `angular.json` (copia de
  `TestJsonData`) y parte de `players` (campo `state` de `Player`, `INITIAL_PLAYERS`).
- Sin seguimiento (nuevos): `TestJsonData/`, `public/icons/match-state/`, `docs/`, y las carpetas
  nuevas de `matches`, `teams/domains` y `players/domains`.

## 10. Pendiente: siguientes pasos

El registro actual solo cubre el **inicio**. Falta, por orden aproximado:

1. **Descanso y reanudar:** nuevos tipos de evento `half_time` y `resume`, y estado `half_time`.
   Hay que decidir cómo se descuenta el descanso del tiempo jugado y del cronómetro.
2. **Cambios:** evento `substitution`, salida y entrada en `matchTimeRecords`, y la función
   `validar-cambio` (no sacar a quien no está en el campo, ni meter a quien ya está).
3. **Goles:** evento `goal` y escritura en `goals`.
4. **Finalizar partido:** evento `end`, cierre de los tramos abiertos y estado `finished`.
5. **Anulación de eventos:** los eventos son solo de añadir; corregir un error es registrar un
   evento `void`, no editar.
6. **Tarjetas:** usar `cards` y `matchCards`.
7. **Datos de ejemplo de un partido en curso** cargados desde el JSON, para verlo sin iniciarlo.
8. **Unificar ids de jugador** (`string` o `number`) entre `Player`, `Goal`, `MatchCard` y
   `MatchTimeRecord`.
9. **Ids de eventos:** `AGENTS.md` pide UUID generados en el cliente; hoy son `number`
   incrementales por decisión del usuario. Pueden chocar al sincronizar sin conexión.
10. **Backend y sincronización:** `app-controlBack/` sigue vacío. Hay que elegir lenguaje (Node,
    Python o C#), con PostgreSQL, y decidir cómo sincronizar tras jugar sin conexión.
11. **Offline de los iconos:** los `.svg` se cachean con `installMode: lazy`, o sea, solo tras
    verlos con conexión. Si deben estar disponibles desde el primer arranque, pasar ese grupo a
    `prefetch` en `ngsw-config.json`.
12. **Botón de play de la lista:** hoy es un enlace a la convocatoria (no inicia directamente).
13. **Resto de pantallas:** entrenamientos, estadísticas, login con equipo por dato, y
    plantillas de partido (`match-templates`).

## 11. Convenciones recordadas

- Código y nombres en inglés; textos de la interfaz en castellano.
- Componentes standalone, sin sufijo `.component`, selector con prefijo `app`.
- Los componentes no inyectan `HttpClient`; se usan contratos `abstract class`.
- `domain/` no importa Angular. La carpeta de jugadores se llama `domains/`.
- CSS por componente por debajo de 8 kB, o `ng build` falla.
- Formato con `npx prettier --write <archivos>` (100 columnas, comillas simples).
