# Mensaje al quitar una parada de ruta fija con historial

## Historia de usuario

Al editar una ruta fija y cambiar o quitar el cliente de una parada, el API responde 500 sin explicación. La causa: la parada se identifica por cliente, así que cambiar el cliente borra la parada vieja, y la base de datos no permite borrarla si ya tiene historial (`route_exclusions` y `scheduled_services` apuntan a ella con `RESTRICT`). El usuario debe ver un mensaje que explique por qué no se puede y qué hacer.

## Contexto técnico

- `PrismaFixedRouteRepository.replaceStops` borra con `deleteMany` las paradas cuyo cliente ya no viene en el formulario.
- `RouteExclusion.fixedRouteStopId` y `ScheduledService.fixedRouteStopId` tienen `onDelete: Restrict`.
- `FixedRoutesService.update` actualiza los campos de la ruta (`update`) **antes** de `replaceStops`, sin transacción común.
- El frontend solo muestra mensajes del API que están en `SAFE_MESSAGE_PATTERNS` (`apps/web/src/lib/i18n-errors.ts`), que incluye `SCHEDULED_SERVICE_MESSAGE_PREFIXES` de `@repo/shared`.

## Decisiones

- **Alcance**: solo mensaje informativo. No se cambia el modelo (no hay parada inactiva ni limpieza de historial).
- **Historial** = la parada tiene al menos un servicio generado (cualquier estado) o una fecha excluida/reprogramada.
- **Validación previa**: antes de guardar cualquier cambio de la ruta, si alguna parada que se quita tiene historial, se responde **409** y no se modifica nada.
- **Mensaje** (corto, nombra a los clientes afectados):
  "No se puede quitar de la ruta a {clientes}: ya {tiene | tienen} servicios en la programación. Agrega al nuevo cliente como otra parada."
- **Ubicación**: la alerta va junto a los botones Guardar/Cancelar (al final del formulario) y además se muestra como toast, para que se vea sin desplazarse.
- **Chips de residuo** en ruta fija (formulario, tarjeta, "Editar servicio" y tabla de programación): máximo 3 visibles; el resto se resume en un contador "+N" con la lista en un tooltip. El detalle del servicio muestra todos.
- **Respaldo**: si aun así la base de datos rechaza el borrado (carrera), se responde 409 con el mismo mensaje sin nombres en vez de 500.
- El prefijo del mensaje se agrega a `SCHEDULED_SERVICE_MESSAGE_PREFIXES` para que el frontend lo muestre tal cual en la alerta del formulario.
- Quitar una parada **sin** historial sigue funcionando igual.

## Criterios de aceptación
1. Cambiar el cliente de una parada con historial muestra el mensaje con el nombre del cliente y no guarda ningún cambio de la ruta.
2. Quitar una parada sin historial se guarda normalmente.
3. Ya no aparece el 500 por `route_exclusions_fixed_route_stop_id_fkey`.

## Archivos impactados
- `packages/shared/src/lib/scheduled-service-messages.ts`
- `apps/api/src/modules/route-scheduling/fixed-routes/domain/ports/fixed-route.repository.port.ts`
- `apps/api/src/modules/route-scheduling/fixed-routes/infrastructure/persistence/prisma-fixed-route.repository.ts`
- `apps/api/src/modules/route-scheduling/fixed-routes/application/fixed-routes.service.ts`

## Pruebas
- `pnpm check-types`, lint api, `pnpm --filter api test` (suite existente).
- Revisión manual del usuario.
