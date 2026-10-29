# Requisitos EARS por tarea — Tipo de residuo por parada de ruta fija

Spec: [`spec.md`](./spec.md) · Plan: [`plan.md`](./plan.md)

Cada tarea del plan tiene aquí sus requisitos verificables en notación EARS. Una tarea se da por hecha cuando todos sus requisitos se cumplen.

Plantillas usadas:

- **Ubicuo:** El sistema deberá …
- **Evento:** Cuando <evento>, el sistema deberá …
- **Estado:** Mientras <estado>, el sistema deberá …
- **No deseado:** Si <condición>, entonces el sistema deberá …
- **Opcional:** Donde <característica>, el sistema deberá …

---

## Fase 1 — Datos y contrato compartido

### T1.1 Modelo y migración

- **T1.1-R1** (Ubicuo) La base de datos deberá tener la tabla `fixed_route_stop_waste_types` con `fixed_route_stop_id`, `waste_type_id` y `organization_id`, única por par parada–tipo.
- **T1.1-R2** (Evento) Cuando se elimine una parada, el sistema deberá eliminar en cascada sus tipos de residuo.
- **T1.1-R3** (Evento) Cuando se aplique la migración, el sistema deberá conservar todas las paradas existentes sin tipos.
- **T1.1-R4** (Ubicuo) El esquema Prisma y la base de datos no deberán presentar drift tras la migración.

### T1.2 Contrato compartido

- **T1.2-R1** (Ubicuo) `fixedRouteStopSchema` deberá exigir `wasteTypeIds` con mínimo un elemento y sin duplicados.
- **T1.2-R2** (Ubicuo) La entidad `FixedRouteStop` deberá exponer `wasteTypes: { id, name }[]`.
- **T1.2-R3** (Ubicuo) `@repo/shared` deberá exportar el tipo de opciones `{ source: 'TARIFA' | 'CATALOGO', items }` y los mensajes de validación nuevos.
- **T1.2-R4** (Ubicuo) `@repo/shared` deberá compilar sin errores.

---

## Fase 2 — API

### T2.1 Persistencia por parada

- **T2.1-R1** (Evento) Cuando se cree una ruta fija, el sistema deberá guardar los tipos de residuo de cada parada en la misma transacción.
- **T2.1-R2** (Evento) Cuando se edite una ruta fija, el sistema deberá reemplazar por completo los tipos de cada parada.
- **T2.1-R3** (Evento) Cuando se lea una ruta fija, el sistema deberá devolver los tipos de cada parada con id y nombre.

### T2.2 Validación al guardar la ruta

- **T2.2-R1** (No deseado) Si un `wasteTypeId` no existe, es de otra organización, no es de tipo `TIPO_RESIDUO` o está inactivo, entonces el sistema deberá responder 400.
- **T2.2-R2** (No deseado) Si el cliente de la parada no es domiciliario y se elige un tipo ordinario, entonces el sistema deberá responder 400 con el mensaje de ordinario.
- **T2.2-R3** (Estado) Mientras el cliente tenga tipos por tarifa vigentes, el sistema deberá rechazar con 400 los tipos que no estén entre ellos.
- **T2.2-R4** (Estado) Mientras el cliente no tenga tipos por tarifa vigentes, el sistema deberá aceptar cualquier tipo del catálogo que cumpla T2.2-R1 y T2.2-R2.
- **T2.2-R5** (No deseado) Si una parada llega sin tipos o con duplicados, entonces el sistema deberá responder 400.

### T2.3 Opciones con catálogo de respaldo

- **T2.3-R1** (Evento) Cuando se consulte `GET /api/fixed-routes/client-waste-types` y el cliente tenga tipos por tarifa, el sistema deberá responder `source: 'TARIFA'` con esos tipos.
- **T2.3-R2** (Evento) Cuando se consulte ese endpoint y el cliente no tenga tipos por tarifa, el sistema deberá responder `source: 'CATALOGO'` con los tipos activos de la organización, sin ordinarios si el cliente no es domiciliario.
- **T2.3-R3** (Evento) Cuando se consulte `GET /api/scheduled-services/client-waste-types`, el sistema deberá responder igual que hoy.

### T2.4 Materialización

- **T2.4-R1** (Evento) Cuando se materialice un servicio de ruta fija, el sistema deberá copiarle los tipos de residuo de su parada.
- **T2.4-R2** (Estado) Mientras la parada no tenga tipos, el sistema deberá materializar el servicio sin tipos, sin error.
- **T2.4-R3** (Evento) Cuando se reprograme un servicio de ruta fija, el servicio resultante deberá conservar los tipos del original.

### T2.5 Sincronización al editar la ruta

- **T2.5-R1** (Evento) Cuando se editen los tipos de una parada, el sistema deberá reemplazar los tipos de sus servicios con fecha de hoy en adelante, en estado `PROGRAMADO` y sin resultado.
- **T2.5-R2** (No deseado) Si un servicio de la parada está en curso, tiene resultado o es de fecha pasada, entonces el sistema no deberá modificar sus tipos.
- **T2.5-R3** (Evento) Cuando solo cambien los tipos, el sistema no deberá enviar notificación de modificación.

### T2.6 Planeados habilitados en conductor y báscula

- **T2.6-R1** (Estado) Mientras el servicio sea `FIXED_ROUTE`, el sistema deberá aceptar en el registro del conductor un tipo que esté en la tarifa del cliente o en los tipos planeados del servicio.
- **T2.6-R2** (Estado) Mientras el servicio sea `FIXED_ROUTE`, `GET /api/driver-portal/services/:id/waste-types` deberá devolver la unión sin duplicados de tarifa y planeados.
- **T2.6-R3** (Estado) Mientras la entrada de báscula pertenezca a un servicio `FIXED_ROUTE`, el sistema deberá aceptar los tipos planeados aunque no estén en tarifa.
- **T2.6-R4** (No deseado) Si el cliente no es domiciliario y el tipo es ordinario, entonces el sistema deberá rechazarlo aunque esté planeado.
- **T2.6-R5** (Estado) Mientras el servicio no sea de ruta fija o no haya servicio, el sistema deberá aplicar la regla actual sin cambios.

---

## Fase 3 — Frontend

### T3.1 Hook de opciones

- **T3.1-R1** (Ubicuo) El hook deberá consultar `GET /api/fixed-routes/client-waste-types` y exponer `source` e `items`.
- **T3.1-R2** (Ubicuo) La query key deberá incluir cliente y fecha.

### T3.2 Formulario de ruta fija

- **T3.2-R1** (Ubicuo) Cada parada deberá mostrar un selector múltiple "Tipos de residuo" debajo de "Dirección".
- **T3.2-R2** (Evento) Cuando se agregue un cliente con `source: 'TARIFA'`, el sistema deberá marcar todos sus tipos.
- **T3.2-R3** (Evento) Cuando se agregue un cliente con `source: 'CATALOGO'`, el sistema deberá mostrar el catálogo sin marcar y el aviso "El cliente no tiene tarifas con tipo de residuo vigentes".
- **T3.2-R4** (Ubicuo) El formulario deberá consultar las opciones con la fecha de inicio de la ruta si es futura, o con la fecha de hoy en otro caso.
- **T3.2-R5** (No deseado) Si alguna parada no tiene tipos, entonces el botón "Guardar" deberá quedar deshabilitado y la parada deberá indicar el faltante.
- **T3.2-R6** (Evento) Cuando se abra una ruta existente, el sistema deberá mostrar los tipos guardados de cada parada sin reemplazarlos por la precarga.
- **T3.2-R7** (Evento) Cuando se guarde la ruta, el sistema deberá enviar los `wasteTypeIds` de cada parada.

### T3.3 Tarjeta de ruta fija

- **T3.3-R1** (Ubicuo) `FixedRouteCard` deberá mostrar con `WasteTypeChips` la unión de los tipos de sus paradas.
- **T3.3-R2** (Estado) Mientras alguna parada no tenga tipos, la tarjeta deberá mostrar "N parada(s) sin residuo".

### T3.4 Edición de servicio de ruta fija

- **T3.4-R1** (Estado) Mientras el servicio sea de ruta fija, `ScheduledServiceEditForm` deberá mostrar los tipos como chips de solo lectura con la nota "Se definen en la ruta fija".
- **T3.4-R2** (Estado) Mientras el servicio sea de ruta fija, el formulario no deberá enviar `wasteTypeIds`.

---

## Fase 4 — Verificación

### T4.1 Chequeos automáticos

- **T4.1-R1** (Ubicuo) `pnpm check-types` deberá terminar sin errores.
- **T4.1-R2** (Ubicuo) `pnpm --filter web lint` y `pnpm --filter api lint` deberán terminar sin errores.
- **T4.1-R3** (Ubicuo) `pnpm --filter api test` deberá pasar.

### T4.2 Revisión manual

- **T4.2-R1** (Evento) Cuando el usuario revise la funcionalidad, los criterios de aceptación 1–12 del spec deberán cumplirse.
