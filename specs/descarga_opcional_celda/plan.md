# Plan: confirmación de descarga opcional por celda de disposición

Spec: [spec.md](./spec.md) · Requisitos: [tasks.md](./tasks.md)

## Fase 1 — Base de datos y shared
- [x] 1.1 `requiresUnloadConfirmation` en `DisposalSite` y valor `SISTEMA` en `DisposalUnloadSource` (schema + migración generada por Prisma).
- [x] 1.2 Shared: campo de la celda en entidad y schemas, `SISTEMA` en `DISPOSAL_UNLOAD_SOURCES`, `unloadConfirmationRequired` en las vistas del viaje.
- [x] 1.3 Shared: función pura `tripRequiresUnloadConfirmation`.

## Fase 2 — Celdas de disposición
- [x] 2.1 Módulo `disposal-sites`: leer, crear y editar `requiresUnloadConfirmation`.

## Fase 3 — Viajes: persistencia
- [x] 3.1 Repositorio: `requiresUnloadConfirmation` de la celda en cada entry del viaje.
- [x] 3.2 Repositorio: `registerEntry` con cierre opcional del viaje y `registerExit` con descarga automática.

## Fase 4 — Viajes: aplicación
- [x] 4.1 Motivo `INGRESO_TARA_SIN_DESCARGA` en `ServiceCompletionReason`.
- [x] 4.2 `registerEntry`: cierre automático de viajes con tara que no exigen confirmación.
- [x] 4.3 `registerExit`: exigir la descarga solo cuando la regla lo pide.
- [x] 4.4 `unloadConfirmationRequired` en las vistas de pesaje, consulta por placa y portal del conductor.

## Fase 5 — Frontend
- [x] 5.1 Casilla en `DisposalSiteForm` e indicador en la lista de celdas.
- [x] 5.2 Pesaje: `WeighingTab`, `PlateLookupPanel` y `UnloadPendingBadge` según `unloadConfirmationRequired`.
- [x] 5.3 Portal del conductor: `DriverDisposalBanner` según `unloadConfirmationRequired`.
- [x] 5.4 Etiqueta del origen `SISTEMA` y de la acción `disposalTrip.finalizedOnEntry`.

## Fase 6 — Verificación
- [x] 6.1 `check-types` de api y web; suite existente de `apps/api` (ajustando fixtures si hace falta). — check-types api/web en 0 errores; suite api 80 suites, 993 tests en verde (fixtures ajustados en 5 specs).
- [ ] 6.2 Lint (lo corre el usuario).
- [ ] 6.3 Pruebas definidas por el usuario.
- [x] 6.4 Revisión manual del usuario: criterios de aceptación 1–13. — probado por el usuario en local 2026-11-25.
