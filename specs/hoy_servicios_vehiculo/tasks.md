# Requisitos EARS por tarea — Vista "Hoy" del conductor con todos los servicios del vehículo

Spec: [`spec.md`](./spec.md) · Plan: [`plan.md`](./plan.md)

Cada tarea del plan tiene aquí sus requisitos verificables en notación EARS. Una tarea se da por hecha cuando todos sus requisitos se cumplen.

Plantillas usadas:

- **Ubicuo:** El sistema deberá …
- **Evento:** Cuando <evento>, el sistema deberá …
- **Estado:** Mientras <estado>, el sistema deberá …
- **No deseado:** Si <condición>, entonces el sistema deberá …
- **Opcional:** Donde <característica>, el sistema deberá …

---

## Fase 1 — API: alcance por vehículo

### T1.1. Scope con vehículos

- **T1.1-R1** (Ubicuo) `DriverServiceScope` deberá incluir `vehicleIds: string[]`.
- **T1.1-R2** (Ubicuo) Todos los constructores del scope deberán compilar con el campo nuevo.

### T1.2. Resolución de vehículos del conductor

- **T1.2-R1** (Evento) Cuando se resuelva el contexto del conductor, el sistema deberá incluir en `vehicleIds` los vehículos de sus `VehicleAssigned` con `isActive = true` y `deletedAt = null`.
- **T1.2-R2** (Evento) Cuando se resuelva el contexto del conductor, el sistema deberá incluir en `vehicleIds` el `vehicleId` de cada una de sus rutas fijas.
- **T1.2-R3** (Ubicuo) `vehicleIds` no deberá contener duplicados y deberá limitarse a la organización activa.
- **T1.2-R4** (No deseado) Si el conductor no tiene vehículos, entonces el sistema deberá dejar `vehicleIds` vacío sin error.

### T1.3. Filtro por vehículo

- **T1.3-R1** (Ubicuo) `driverScopeWhere` deberá incluir los servicios con `vehicleId IN vehicleIds`, además de los criterios actuales.
- **T1.3-R2** (Estado) Mientras `vehicleIds` esté vacío, el filtro deberá ser equivalente al actual.
- **T1.3-R3** (Ubicuo) `findForDriverOnDate` deberá seguir excluyendo los servicios `CANCELADO` y los de otras fechas.
- **T1.3-R4** (Ubicuo) El detalle, el avance de estado y el registro de recolección deberán aceptar los servicios del vehículo del conductor.
- **T1.3-R5** (No deseado) Si un servicio no pertenece al scope (otro vehículo, otro conductor, otra ruta), entonces el sistema deberá rechazarlo como hoy.

### T1.4. Próximos por vehículo

- **T1.4-R1** (Ubicuo) `findDriverUpcomingAdHoc` deberá incluir los servicios `AD_HOC` futuros con `vehicleId IN vehicleIds`, además de los de `driverId = conductor`.

### T1.5. Solicitudes programadas con servicio

- **T1.5-R1** (Evento) Cuando se confirme la programación de una solicitud, el sistema deberá dejar `WasteRequest.scheduledServiceId` apuntando al `ScheduledService` creado.
- **T1.5-R2** (No deseado) Si se encuentra un camino que programa sin crear servicio, entonces deberá reportarse al usuario antes de cambiar código.

---

## Fase 2 — API: origen del servicio

### T2.1. Campo `origin`

- **T2.1-R1** (Ubicuo) `DriverServiceItem` deberá incluir `origin: 'FIXED_ROUTE' | 'AD_HOC' | 'WASTE_REQUEST'`.
- **T2.1-R2** (Ubicuo) api y web deberán compilar con el tipo actualizado.

### T2.2. Cálculo de `origin`

- **T2.2-R1** (Opcional) Donde el servicio tenga una `WasteRequest` enlazada, el sistema deberá devolver `origin = 'WASTE_REQUEST'`.
- **T2.2-R2** (Ubicuo) En otro caso, `origin` deberá ser igual a `sourceType`.
- **T2.2-R3** (Ubicuo) El cálculo deberá resolverse en una sola consulta por lote, sin una consulta por servicio.

---

## Fase 3 — Frontend

### T3.1. Tipo web

- **T3.1-R1** (Ubicuo) El tipo `DriverServiceItem` de `driver-portal.ts` deberá incluir `origin`.

### T3.2. Badge de origen

- **T3.2-R1** (Ubicuo) `DriverServiceCard` deberá mostrar "Ruta fija", "Puntual" o "Solicitud" según `origin`.
- **T3.2-R2** (Ubicuo) El badge deberá usar los componentes shadcn y los tokens del sistema de diseño existentes.

### T3.3. Estado vacío

- **T3.3-R1** (Estado) Mientras no haya servicios hoy, la vista deberá mostrar "No hay servicios programados para tu vehículo hoy."
- **T3.3-R2** (Ubicuo) El orden, la separación próximo / siguientes / completados y el banner de disposición no deberán cambiar.

---

## Fase 4 — Verificación

### T4.1. Verificación automática

- **T4.1-R1** (Ubicuo) `pnpm check-types` deberá terminar sin errores.
- **T4.1-R2** (Ubicuo) `pnpm lint` deberá terminar sin errores nuevos.
- **T4.1-R3** (Ubicuo) `pnpm --filter api test` deberá pasar, sin agregar specs nuevos.

### T4.2. Revisión manual

- **T4.2-R1** (Ubicuo) El usuario deberá validar los criterios de aceptación 1–8 del spec.
