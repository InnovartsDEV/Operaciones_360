# Requisitos EARS por tarea — Ruta a la celda de disposición

Spec: [`spec.md`](./spec.md) · Plan: [`plan.md`](./plan.md)

Cada tarea del plan tiene aquí sus requisitos verificables en notación EARS. Una tarea se da por hecha cuando todos sus requisitos se cumplen.

Plantillas usadas:

- **Ubicuo:** El sistema deberá …
- **Evento:** Cuando <evento>, el sistema deberá …
- **Estado:** Mientras <estado>, el sistema deberá …
- **No deseado:** Si <condición>, entonces el sistema deberá …
- **Opcional:** Donde <característica>, el sistema deberá …

---

## Fase 1 — Contrato

### T1.1 Shared: `DriverDisposalCell` y `cells`

- **T1.1-R1** (Ubicuo) `@repo/shared` deberá exportar `DriverDisposalCell` con los campos de `DriverDisposalSite` más `wasteTypes: { id: string; name: string }[]`.
- **T1.1-R2** (Ubicuo) La variante no `NONE` de `DriverDisposal` deberá incluir `cells: DriverDisposalCell[]`.
- **T1.1-R3** (Ubicuo) `DriverDisposalSite` y el campo `sites` de `DriverDisposal` no deberán cambiar.
- **T1.1-R4** (Ubicuo) `@repo/shared` deberá compilar sin errores.

---

## Fase 2 — API

### T2.1 `getDisposal` con celdas y residuos

- **T2.1-R1** (Ubicuo) `DISPOSAL_TRIP_SELECT.entries` deberá seleccionar `disposalSiteId` y `wasteTypeId`.
- **T2.1-R2** (Estado) Mientras el viaje del conductor esté en `EN_PLANTA`, el sistema deberá devolver en `cells` una celda por cada `disposalSiteId` distinto de las entradas del viaje, con los datos de `DisposalSite` y los residuos de las entradas asignadas a esa celda.
- **T2.1-R3** (Ubicuo) El sistema deberá ordenar `cells` por nombre de celda y los residuos de cada celda por nombre, sin residuos repetidos.
- **T2.1-R4** (Evento) Cuando se resuelvan los nombres de residuo, el sistema deberá usar `parameterNames` de la organización del conductor.
- **T2.1-R5** (No deseado) Si una entrada no tiene `disposalSiteId`, entonces el sistema no deberá generar celda para ella.
- **T2.1-R6** (No deseado) Si el nombre de un residuo no se encuentra, entonces el sistema deberá omitirlo de la celda sin fallar la consulta.
- **T2.1-R7** (Estado) Mientras el estado sea `GO_TO_DISPOSAL` o `FINALIZADO`, el sistema deberá devolver `cells: []`.
- **T2.1-R8** (Ubicuo) El sistema deberá seguir devolviendo `sites`, `vehicle`, `trip` y `pendingServiceCount` igual que antes en todos los estados.
- **T2.1-R9** (Ubicuo) `getDisposal` no deberá crear ni modificar viajes, entradas ni servicios.
- **T2.1-R10** (Ubicuo) La suite existente de `driver-portal.service.spec.ts` deberá pasar (ajustando solo fixtures/mocks, sin pruebas nuevas).

---

## Fase 3 — Frontend

### T3.1 `DriverDisposalCellMap`

- **T3.1-R1** (Ubicuo) El sistema deberá exponer `DriverDisposalCellMap` en `components/driver-portal/`, cargado con `lazy` desde el banner.
- **T3.1-R2** (Ubicuo) El mapa deberá mostrar un marcador por cada celda con `lat` y `lng`, con su nombre en el popup.
- **T3.1-R3** (Estado) Mientras la posición del conductor esté disponible (`useDriverPosition`), el mapa deberá mostrar su marcador y una línea punteada hacia cada celda con coordenadas.
- **T3.1-R4** (Ubicuo) El mapa deberá ajustar el encuadre a todos los puntos visibles (`FitPoints`).
- **T3.1-R5** (No deseado) Si ninguna celda tiene coordenadas, entonces el banner no deberá renderizar el mapa.

### T3.2 Banner en `EN_PLANTA`

- **T3.2-R1** (Estado) Mientras el estado sea `EN_PLANTA` con una celda, el titular deberá ser "Dirígete a la celda {nombre}".
- **T3.2-R2** (Estado) Mientras el estado sea `EN_PLANTA` con varias celdas, el titular deberá ser "Descarga en {n} celdas".
- **T3.2-R3** (Estado) Mientras el estado sea `EN_PLANTA` sin celdas, el banner deberá mostrar el titular y el texto actuales.
- **T3.2-R4** (Ubicuo) Cada celda deberá mostrar nombre, dirección y horario (si existen) y la lista de residuos que se descargan en ella.
- **T3.2-R5** (No deseado) Si la celda no tiene `lat` o `lng`, entonces el sistema deberá mostrar "Sin coordenadas." en su fila y no dibujar su pin.
- **T3.2-R6** (Estado) Mientras al menos una celda tenga coordenadas, el banner deberá mostrar `DriverDisposalCellMap` debajo de la lista.
- **T3.2-R7** (Ubicuo) El banner no deberá incluir enlaces de navegación externa (Google Maps, Waze).
- **T3.2-R8** (Estado) Mientras el estado sea `GO_TO_DISPOSAL` o `FINALIZADO`, el banner deberá verse igual que antes de este cambio.

---

## Fase 4 — Verificación

### T4.1 Verificación automática

- **T4.1-R1** (Ubicuo) `pnpm check-types` deberá terminar sin errores.
- **T4.1-R2** (Ubicuo) `pnpm --filter web lint` y `pnpm --filter api lint` deberán terminar sin errores nuevos.
- **T4.1-R3** (Ubicuo) `pnpm --filter api test` deberá pasar.

### T4.2 Revisión manual

- **T4.2-R1** (Ubicuo) El usuario deberá validar los criterios de aceptación 1–7 del spec.
