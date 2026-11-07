# Plan: Generadores del cliente

Spec: [spec.md](./spec.md) · Requisitos: [tasks.md](./tasks.md)

## Fase 1 — Datos
- [x] 1.1 Migración: tablas `generadores`, `cliente_generador`, `waste_request_generador`; `generator_id` en `disposal_trip_entries`; eliminar `is_waste_generator` y `waste_generator_name` de la solicitud.
- [x] 1.2 Tipos y esquemas en `@repo/shared` (generador, alta/edición, generadores de la solicitud, generador del residuo en báscula).

## Fase 2 — Catálogo y asociación
- [x] 2.1 API: servicio de generadores (crear o reutilizar por documento, asociar, desasociar, editar, activar) y endpoints internos bajo el cliente.
- [x] 2.2 API del portal: listar, agregar y quitar generadores del cliente.
- [x] 2.3 Interno: pestaña "Generadores" en la ficha del cliente.
- [x] 2.4 Portal: sección "Mis generadores".

## Fase 3 — Solicitud
- [x] 3.1 API: generadores en crear, enviar borrador y editar la solicitud; validación de pertenencia al cliente; detalle con generadores; herramienta de IA.
- [x] 3.2 Asistente (portal e interno): sección "Generadores" con selección múltiple y "Agregar generador"; edición; detalle interno y portal.

## Fase 4 — Báscula
- [x] 4.1 API: `generatorId` en el registro de ingreso, validación contra los generadores del cliente, copia de nombre y documento; endpoint para listar y crear generadores del cliente del servicio.
- [x] 4.2 Formulario de ingreso: lista de generadores (primero los de la solicitud), preselección y "Nuevo generador".
- [x] 4.3 Tiquete, exportación, consulta de placa y portal con nombre y documento del generador. Nota: el tiquete PDF y el Excel conservan su formato fijo (mismas columnas); muestran el nombre guardado del generador. El documento se ve en el detalle de pesaje (báscula y portal).

## Fase 5 — Verificación
- [x] 5.1 `pnpm check-types`, `pnpm --filter api test` (actualizando las pruebas existentes afectadas) y lint de los archivos tocados sin errores.
- [ ] 5.2 Revisión manual del usuario: criterios de aceptación 1–7.
