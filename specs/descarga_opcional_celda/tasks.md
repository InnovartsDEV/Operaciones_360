# Requisitos EARS por tarea — Confirmación de descarga opcional por celda

Spec: [`spec.md`](./spec.md) · Plan: [`plan.md`](./plan.md)

Cada tarea del plan tiene aquí sus requisitos verificables en notación EARS. Una tarea se da por hecha cuando todos sus requisitos se cumplen.

Plantillas usadas:

- **Ubicuo:** El sistema deberá …
- **Evento:** Cuando <evento>, el sistema deberá …
- **Estado:** Mientras <estado>, el sistema deberá …
- **No deseado:** Si <condición>, entonces el sistema deberá …
- **Opcional:** Donde <característica>, el sistema deberá …

---

## Fase 1 — Base de datos y shared

### T1.1. Esquema

- **T1.1-R1** (Ubicuo) `DisposalSite` deberá tener `requiresUnloadConfirmation Boolean @default(true)` mapeado a `requires_unload_confirmation`.
- **T1.1-R2** (Ubicuo) El enum `DisposalUnloadSource` deberá incluir `SISTEMA`.
- **T1.1-R3** (Ubicuo) La migración deberá generarse con Prisma, sin editar el SQL a mano.
- **T1.1-R4** (Evento) Cuando se aplique la migración, todas las celdas existentes deberán quedar con `requiresUnloadConfirmation = true`.

### T1.2. Tipos y schemas compartidos

- **T1.2-R1** (Ubicuo) La entidad de celda de `@repo/shared` deberá exponer `requiresUnloadConfirmation: boolean`.
- **T1.2-R2** (Ubicuo) Los schemas de crear y editar celda deberán aceptar `requiresUnloadConfirmation` booleano opcional; al crear sin el campo deberá quedar `true`.
- **T1.2-R3** (Ubicuo) `DISPOSAL_UNLOAD_SOURCES` deberá incluir `SISTEMA`.
- **T1.2-R4** (Ubicuo) La vista del viaje de pesaje y el viaje del portal del conductor deberán incluir `unloadConfirmationRequired: boolean`.

### T1.3. Regla

- **T1.3-R1** (Ubicuo) `tripRequiresUnloadConfirmation` deberá ser una función pura, sin Prisma ni servicios de Nest.
- **T1.3-R2** (Evento) Cuando al menos una entry tenga una celda con `requiresUnloadConfirmation = true`, la función deberá devolver `true`.
- **T1.3-R3** (No deseado) Si alguna entry no tiene celda, entonces la función deberá devolver `true`.
- **T1.3-R4** (No deseado) Si el viaje no tiene entries, entonces la función deberá devolver `true`.
- **T1.3-R5** (Evento) Cuando todas las entries tengan celda y ninguna la exija, la función deberá devolver `false`.

---

## Fase 2 — Celdas de disposición

### T2.1. Módulo `disposal-sites`

- **T2.1-R1** (Ubicuo) Listar y consultar celdas deberá devolver `requiresUnloadConfirmation`.
- **T2.1-R2** (Evento) Cuando se cree o edite una celda con `requiresUnloadConfirmation`, el sistema deberá guardarlo.
- **T2.1-R3** (Evento) Cuando se edite una celda sin enviar el campo, el sistema deberá conservar el valor actual.
- **T2.1-R4** (Ubicuo) Los permisos de crear y editar celdas no deberán cambiar.

---

## Fase 3 — Viajes: persistencia

### T3.1. Celda en las entries

- **T3.1-R1** (Ubicuo) Las entries del viaje cargadas por el repositorio deberán incluir el `requiresUnloadConfirmation` de su celda, o nulo si no tienen celda.
- **T3.1-R2** (Ubicuo) El valor deberá leerse aunque la celda esté inactiva o eliminada.

### T3.2. Ingreso y salida

- **T3.2-R1** (Evento) Cuando `registerEntry` reciba la orden de cerrar el viaje, el repositorio deberá, en una sola transacción, crear las entries, guardar el ingreso, dejar `status = FINALIZADO`, `exitAt = entryAt`, `unloadedAt = entryAt`, `unloadedSource = SISTEMA` y repartir el neto con `allocateTripNetWeightInTx`.
- **T3.2-R2** (Evento) Cuando `registerEntry` no reciba esa orden, el comportamiento deberá ser el actual (`EN_PLANTA`).
- **T3.2-R3** (Evento) Cuando `registerExit` reciba la orden de marcar la descarga automática y el viaje no tenga `unloadedAt`, el repositorio deberá guardar `unloadedAt = exitAt` y `unloadedSource = SISTEMA`, sin conductor ni miembro, en la misma transacción de la salida.
- **T3.2-R4** (No deseado) Si el viaje ya tiene `unloadedAt`, entonces `registerExit` no deberá sobrescribir la descarga.

---

## Fase 4 — Viajes: aplicación

### T4.1. Motivo de completado

- **T4.1-R1** (Ubicuo) `ServiceCompletionReason` deberá incluir `INGRESO_TARA_SIN_DESCARGA`.
- **T4.1-R2** (Ubicuo) `WasteRequestCompletionAdapter` deberá seguir funcionando sin cambios.

### T4.2. Ingreso

- **T4.2-R1** (Evento) Cuando se registre el ingreso de un viaje `ENTRADA_TARA` y `tripRequiresUnloadConfirmation` devuelva `false` para sus entries, el sistema deberá cerrar el viaje en el ingreso.
- **T4.2-R2** (Evento) Cuando el viaje se cierre en el ingreso, el sistema deberá notificar `SERVICE_COMPLETION_PORT` con `INGRESO_TARA_SIN_DESCARGA`, llamar `ensureOpenTripSafely` y registrar `disposalTrip.finalizedOnEntry` en la auditoría.
- **T4.2-R3** (Evento) Cuando se registre el ingreso de un viaje `ENTRADA_SALIDA`, o de uno `ENTRADA_TARA` que exija la confirmación, el viaje deberá quedar `EN_PLANTA` como hoy.
- **T4.2-R4** (Ubicuo) La auditoría de `disposalTrip.entryRegistered` deberá incluir `unloadConfirmationRequired`.

### T4.3. Salida

- **T4.3-R1** (No deseado) Si el viaje exige la confirmación y no tiene `unloadedAt`, entonces `registerExit` deberá rechazar con `DISPOSAL_UNLOAD_PENDING_MESSAGE`.
- **T4.3-R2** (Evento) Cuando el viaje no exija la confirmación y no tenga `unloadedAt`, `registerExit` deberá registrar la salida y marcar la descarga automática.
- **T4.3-R3** (Ubicuo) La auditoría de `disposalTrip.exitRegistered` deberá incluir `unloadConfirmationRequired`.
- **T4.3-R4** (Estado) Mientras un viaje que no exige la confirmación esté `EN_PLANTA`, el conductor y el operador deberán poder confirmar la descarga con su origen real.

### T4.4. Vistas

- **T4.4-R1** (Ubicuo) Las vistas de viaje de pesaje, detalle, consulta por placa y portal del conductor deberán incluir `unloadConfirmationRequired`, calculado con `tripRequiresUnloadConfirmation`.
- **T4.4-R2** (Estado) Mientras el viaje esté `PENDIENTE_INGRESO` y no tenga entries, `unloadConfirmationRequired` deberá ser `true`.

---

## Fase 5 — Frontend

### T5.1. Celdas

- **T5.1-R1** (Ubicuo) `DisposalSiteForm` deberá mostrar la casilla "Exige confirmar la descarga", marcada por defecto al crear.
- **T5.1-R2** (Ubicuo) La lista de celdas deberá indicar qué celdas no exigen la confirmación.

### T5.2. Pesaje

- **T5.2-R1** (Estado) Mientras un viaje `EN_PLANTA` no exija la confirmación, `WeighingTab` y `PlateLookupPanel` deberán permitir registrar el pesaje vacío sin confirmar la descarga.
- **T5.2-R2** (Estado) Mientras un viaje `EN_PLANTA` no exija la confirmación, `UnloadPendingBadge` no deberá mostrar "Esperando descarga".
- **T5.2-R3** (Estado) Mientras un viaje `EN_PLANTA` sin descarga no exija la confirmación, "Confirmar descarga" deberá seguir disponible como acción secundaria.
- **T5.2-R4** (Estado) Mientras un viaje exija la confirmación, el comportamiento deberá ser el actual.

### T5.3. Portal del conductor

- **T5.3-R1** (Estado) Mientras el viaje del conductor esté `EN_PLANTA` y no exija la confirmación, `DriverDisposalBanner` deberá indicar que puede pasar a báscula sin confirmar y mostrar el botón de confirmar como opcional.

### T5.4. Etiquetas

- **T5.4-R1** (Ubicuo) El detalle del viaje deberá mostrar el origen `SISTEMA` como "Automática (no requerida)".
- **T5.4-R2** (Ubicuo) `audit-log.ts` deberá tener un nombre legible para `disposalTrip.finalizedOnEntry`.

---

## Fase 6 — Verificación

- **T6.1-R1** (Ubicuo) `check-types` de api y web deberá pasar.
- **T6.1-R2** (Ubicuo) La suite existente de `apps/api` deberá pasar; los fixtures que construyan `DisposalTrip` o `DisposalSite` se ajustan al tipo nuevo.
- **T6.2-R1** (Ubicuo) El lint lo corre el usuario.
- **T6.3-R1** (Ubicuo) Las pruebas adicionales las define el usuario.
- **T6.4-R1** (Ubicuo) El usuario revisa manualmente los criterios de aceptación 1–13.
