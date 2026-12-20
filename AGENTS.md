# AGENTS.md

App para un entrenador de fútbol (alineación, cambios, minutos jugados, goles, asistencia a entrenamientos). PWA en Angular.

## Layout
- La app Angular está en `app-control/`, no en la raíz. Ejecuta todos los comandos desde `app-control/`.
- `app-control/` tiene su propio `.git` (con commits). `AppControl/` tiene otro `.git` sin commits donde `app-control/` figura como no rastreado. No asumas cuál es el repo definitivo: pregunta antes de hacer commits desde la raíz.
- `app-controlBack/` está vacío y reservado para el backend. Base de datos PostgreSQL; lenguaje (Node, Python o C#) sin decidir.
- Stack: Angular 21.2, componentes standalone (sin NgModules), CSS propio (sin librería de UI), Vitest, PWA con `@angular/service-worker`.

## Comandos (desde `app-control/`)
- No hay scripts de lint ni typecheck. El único chequeo de tipos es `npx ng build`.
- Tests: `npx ng test --watch=false`. Sin `--watch=false` se queda en modo watch.
- Un archivo: `npx ng test --watch=false --include src/app/app.spec.ts`. Por nombre: `--filter "<regex>"`.
- Formato: `npx prettier --write <archivos>` (100 columnas, comillas simples, parser `angular` en HTML). Prettier no está en ningún script ni hook.
- Usa `npx ng ...`: el `ng` global puede no estar en el PATH (`%APPDATA%\npm`).

## PWA
- El service worker solo se registra en build de producción (`enabled: !isDevMode()` en `src/app/app.config.ts`). `ng serve` normal no lo activa y no sirve para probar el modo offline.
- Para probarlo: `npx ng build` y `npx http-server -p 8080 -c-1 dist/app-control/browser`, en ventana de incógnito.
- `ng build` usa producción por defecto. Falla si el bundle inicial supera 1 MB o el CSS de un componente supera 8 kB.
- Qué se cachea se define en `ngsw-config.json`. Si añades tipos de archivo o llamadas a la API que deban funcionar sin conexión, hay que ampliar ese archivo.

## Convenciones
- Archivos sin sufijo `.component` (`app.ts`, `shell.ts`); selector con prefijo `app`. Genera con `npx ng generate component <ruta> --skip-tests` y añade el test a mano si hace falta.
- TypeScript estricto: `noPropertyAccessFromIndexSignature` (usa `obj['clave']` en índices), `noImplicitReturns`, `strictTemplates`.
- Textos de la interfaz en español (`<html lang="es">`).

## Arquitectura (decidida, se implementa por fases)
- `src/app/core/` (shell, PWA, http, sync), `src/app/shared/ui/`, `src/app/features/<feature>/{domain,data,state,ui}`. Features: `players`, `trainings`, `matches` y, más adelante, `match-templates`. Rutas con carga diferida (`loadComponent`).
- Hoy solo existen `core/layout/shell` y `ui/pages` de cada feature. Crea las capas `domain/data/state` cuando se implemente cada feature, no antes.
- `domain/` no importa nada de Angular. Las reglas de negocio son funciones puras con tests (`calcular-minutos`, `marcador`, `validar-cambio`).
- Los contratos son `abstract class` usadas como token de inyección (`PlayerRepository`, `MatchReader`, `MatchWriter`). El backend no está elegido, así que ningún componente inyecta `HttpClient` directamente.
- Los minutos jugados no se guardan como contador: se calculan desde eventos con marca de tiempo (inicio, pausa, cambio, gol), para sobrevivir al bloqueo del móvil.
- Los eventos de partido llevan UUID generado en el cliente y son solo de añadir: corregir un error es registrar un evento de anulación, no editar.
- Al crear un partido desde una plantilla se copia su configuración. Editar la plantilla no cambia partidos ya jugados.
- Debe funcionar sin conexión durante el partido y sincronizar después. Habrá inicio de sesión, y cada dato pertenece a un equipo.

## Estado
- Fase 0 hecha (PWA, shell con barra inferior, rutas con carga diferida). La pantalla de jugadores usa datos de prueba en `players-page.ts`; aún no hay repositorio ni capa `data/`.
- Código y nombres en inglés; textos de la interfaz en castellano. La carpeta del dominio de jugadores se llama `domains/` (no `domain/`).
