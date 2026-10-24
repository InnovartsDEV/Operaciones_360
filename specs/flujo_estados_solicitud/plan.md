# Plan: Flujo de estados de la solicitud

Spec: [spec.md](./spec.md) · Requisitos: [tasks.md](./tasks.md)

## Fase 1 — Datos y contratos compartidos
- [x] 1.1 Migración: valores `PENDIENTE_CREACION_SIESA` y `RECHAZADA_CLIENTE` en `WasteRequestStatus`; backfill de solicitudes `BLOQUEADA` de cliente no verificado con `quote_responded_at` → `PENDIENTE_CREACION_SIESA`.
- [x] 1.2 `@repo/shared`: enum de estados, etiquetas y variantes de badge, nueva tabla `WASTE_REQUEST_STATUS_TRANSITIONS` (con `RECHAZADA` final), estados solo de sistema/cliente.

## Fase 2 — API: entrada y transiciones
- [x] 2.1 Estado de entrada por cliente (`persist`/`resolveStatus`): nuevo → `BLOQUEADA`; verificado con mora o Siesa caído → `BLOQUEADA`; verificado al día → `PROGRAMADA` + `pendienteDeProgramacion`, con motivo y avisos actuales.
- [x] 2.2 `changeStatus`: reglas condicionadas (`BLOQUEADA` → `PROGRAMADA` solo verificado; `PROGRAMADA` → `PENDIENTE_COTIZACION` solo sin servicio programado y cancelando propuestas pendientes), motivo obligatorio.
- [x] 2.3 Decisión del cliente: aceptar de cliente nuevo → `PENDIENTE_CREACION_SIESA`; rechazar → `RECHAZADA_CLIENTE` con el aviso actual al comercial.
- [x] 2.4 Revalidación: aplica a `PENDIENTE_CREACION_SIESA` (al día → programación, mora → `BLOQUEADA`); el sync solo revalida ese estado.
- [x] 2.5 Entregas sin recogida: elegibilidad de propuesta y aprobación con `PENDIENTE_CREACION_SIESA` y con solicitudes sin cotización; omitir reglas de vigencia de contrato si no hay contrato.
- [x] 2.6 Correos a comercial y contabilidad: plantilla nueva "Cliente nuevo por verificar" al crear, correo actual al pasar a `PENDIENTE_CREACION_SIESA`, correo de mora tras revalidación.
- [x] 2.7 Barrido de usos de estados en la API (repositorio, cartera congelada, reportes, exportación, herramientas de IA, cierre automático, atrasos, propuestas).

## Fase 3 — API: sync automático
- [x] 3.1 Cron diario 6 AM `America/Bogota` que sincroniza clientes Siesa de todas las organizaciones reutilizando el servicio actual.

## Fase 4 — Web interna
- [x] 4.1 Badge, filtros y formulario de cambio de estado con los estados y transiciones nuevos (incluido "Pendiente de programación" desde bloqueada y "Volver a cotización").
- [x] 4.2 Detalle de la solicitud: motivo del rechazo del cliente y acciones "Renegociar" / "Cerrar como rechazada" en `RECHAZADA_CLIENTE`.

## Fase 5 — Portal
- [x] 5.1 Estado, badge y línea de tiempo del portal para `PENDIENTE_CREACION_SIESA` y `RECHAZADA_CLIENTE`; mensaje de confirmación al crear según el estado de entrada.

## Fase 6 — Verificación
- [x] 6.1 `pnpm check-types`, `pnpm --filter api test` (actualizando solo las pruebas existentes afectadas) y lint de los archivos tocados sin errores nuevos.
- [ ] 6.2 Revisión manual del usuario: criterios de aceptación 1–13.
- [ ] 6.3 Escribir las pruebas del spec. **Solo cuando el usuario lo indique.**
