# Marcar como atrasados los servicios programados no realizados

## Historia de usuario

Si a un conductor se le programó una recogida y no se realizó, hoy el servicio sigue viéndose como "Programado" (o en el estado en que quedó) sin ninguna señal de que ya pasó su hora. El coordinador no lo distingue en la programación y el conductor no lo ve como pendiente en su portal. Se necesita que el servicio aparezca claramente como **atrasado**, tanto en la programación como en el portal del conductor.

## Contexto técnico (estado actual)

- `ScheduledService` (`apps/api/prisma/schema.prisma`) tiene `status` (`PROGRAMADO | CONFIRMADO | EN_RUTA | RECOLECTANDO | PENDIENTE_INGRESO | EJECUTADO | CANCELADO`), `serviceDate` (`@db.Date`), `pickupTime` (`"HH:mm"`, nullable) y `durationMinutes` (nullable). No existe estado "atrasado" y nada cambia el estado de un servicio por paso del tiempo.
- `isScheduledServiceCompleted` (`packages/shared/src/entities/fixed-route.ts`) considera completados `PENDIENTE_INGRESO` y `EJECUTADO`.
- `apps/api/src/modules/route-scheduling/driver-portal/domain/driver-kpis.ts` ya define la fecha límite de un servicio (`serviceDeadline`): inicio de la ventana (`pickupTime`) más `durationMinutes`, en hora de Bogotá; sin `pickupTime` el límite es el fin del día. Se usa para el KPI "a tiempo".
- Programación (web): `apps/web/src/routes/route-schedule.tsx` (tabla, badge de estado ~L400) y `ScheduleServiceDetailDialog.tsx` (badge de estado). Etiquetas y clases en `apps/web/src/features/scheduling/lib/schedule-labels.ts`. Las filas (`ScheduleServiceRow`) ya traen `serviceDate`, `pickupTime`, `durationMinutes` y `status`.
- Portal conductor (web): `DriverServiceCard.tsx` y `routes/conductor/servicios/$id.tsx` usan `ServiceStatusBadge` (`components/driver-portal/ServiceStatus.tsx`). Los items (`DriverServiceItem`) ya traen los mismos campos.
- Portal conductor (api): `getTodayServices` solo devuelve servicios de hoy (`findForDriverOnDate`); un servicio de un día anterior sin realizar solo aparece en el historial (`findDriverHistory`, `serviceDate < mañana`). `assertToday` impide al conductor ejecutar acciones sobre servicios que no son de hoy.

## Decisiones confirmadas

| Tema | Decisión |
|---|---|
| Dónde se muestra | Programación (admin) y portal del conductor |
| Naturaleza | Indicador de solo lectura sobre servicios no realizados; no es una acción |
| Badge | Se agrega junto al estado, no lo reemplaza |
| Portal | Solo badge, sin sección nueva |
| Programación | Badge + filtro por atrasados |

## Decisiones adicionales (a validar si no convienen)

- **Atrasado es derivado, no un estado nuevo**: no se agrega valor al enum ni migración. Se calcula con la hora actual.
- **Regla**: un servicio está atrasado cuando su estado no es completado (`PENDIENTE_INGRESO`, `EJECUTADO`) ni `CANCELADO` y la hora actual (Bogotá) es posterior a su fecha límite (fin de la ventana `pickupTime + durationMinutes`; sin hora, fin del día).
- **Estado original visible**: el badge de estado no se reemplaza; se agrega un badge adicional "Atrasado" junto a él, para no perder si estaba "En ruta" o "Programado".
- **Lógica compartida**: una función pura nueva en `@repo/shared` decide si un servicio está atrasado, para que programación y portal usen la misma regla. No se modifica `driver-kpis.ts`.
- **Cálculo en cliente**: los badges se evalúan en la web con la hora actual a partir de los campos que ya recibe; los DTO de respuesta no cambian.
- **Portal del conductor**: solo badge; no hay sección "Atrasados" ni endpoint nuevo (decisión del usuario).
- **Acciones**: la regla "solo se puede operar un servicio del día" no cambia; un servicio atrasado de un día anterior se muestra pero el conductor no lo opera (reprogramar/cancelar lo hace el coordinador).
- **Filtro**: la programación agrega un filtro "Atrasados" resuelto en el servidor (parámetro `overdue` del listado paginado) para que respete la paginación.

## Alcance funcional

### 1. Regla de atraso (compartida)
- Función pura en `packages/shared` que recibe fecha, hora, duración, estado y "ahora" y devuelve si está atrasado.
- Usa hora de Bogotá, independiente de la zona horaria del navegador.

### 2. Programación
- Badge "Atrasado" junto al estado en la tabla y en el diálogo de detalle.
- Filtro rápido "Solo atrasados".

### 3. Portal del conductor
- Badge "Atrasado" en la tarjeta y en el detalle del servicio.

## Fuera de alcance
- Nuevo valor de estado persistido, migraciones o job que cambie estados.
- Notificaciones o correos por atraso.
- Cambiar el KPI "a tiempo" / cumplimiento ni `driver-kpis.ts`.
- Permitir al conductor operar servicios de días pasados.
- Cancelar o reprogramar automáticamente servicios atrasados.
- Cambios al portal del cliente.

## Criterios de aceptación
1. Un servicio `PROGRAMADO`/`CONFIRMADO`/`EN_RUTA`/`RECOLECTANDO` cuya ventana ya terminó muestra "Atrasado" en programación y en el portal.
2. Un servicio `EJECUTADO`, `PENDIENTE_INGRESO` o `CANCELADO` nunca muestra "Atrasado".
3. Un servicio con ventana aún vigente (o del futuro) no muestra "Atrasado".
4. Un servicio sin hora de recogida se marca atrasado solo cuando termina su día en Bogotá.
5. El estado original sigue visible junto al badge "Atrasado".
6. El filtro "Atrasados" en programación lista únicamente servicios atrasados, respetando paginación y demás filtros.

## Archivos impactados (referencia para implementación)
- `packages/shared/src/lib/scheduled-service-overdue.ts` (nuevo) y export en `packages/shared/src/index.ts`.
- `packages/shared/src/schemas/schedule-services.ts` (parámetro `overdue`).
- `apps/api/src/modules/route-scheduling/fixed-routes/` (puerto, servicio y repositorio de `findPage`).
- `apps/web/src/features/scheduling/api/hooks.ts`, `lib/schedule-labels.ts`.
- `apps/web/src/routes/route-schedule.tsx`, `ScheduleServiceDetailDialog.tsx`.
- `apps/web/src/components/driver-portal/ServiceStatus.tsx`, `DriverServiceCard.tsx`, `routes/conductor/servicios/$id.tsx`.

## Archivos que no se tocan (otro agente trabaja en el repo)
- Se evita editar `driver-kpis.ts`, `weighing`/`disposal-trips`, `waste-requests`, `schema.prisma` y migraciones.
- Antes de editar un archivo compartido ya modificado en el árbol (`git status`), se verifica que no tenga cambios ajenos pendientes.

## Pruebas esperadas
- Spec unitaria de la función compartida (estados, ventana, sin hora, cambio de día, borde exacto).
- Spec del repositorio/servicio de programación para el filtro `overdue`.
- `pnpm check-types`, `pnpm --filter web lint`, `pnpm --filter api test -- schedule-services`.
- Verificación manual de UI por parte del usuario (no se automatiza navegador).
