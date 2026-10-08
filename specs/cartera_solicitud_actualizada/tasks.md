# Requisitos EARS por tarea — Cartera de la solicitud siempre actualizada

Spec: [`spec.md`](./spec.md) · Plan: [`plan.md`](./plan.md)

Cada tarea del plan tiene aquí sus requisitos verificables en notación EARS. Una tarea se da por hecha cuando todos sus requisitos se cumplen.

Plantillas usadas:

- **Ubicuo:** El sistema deberá …
- **Evento:** Cuando <evento>, el sistema deberá …
- **Estado:** Mientras <estado>, el sistema deberá …
- **No deseado:** Si <condición>, entonces el sistema deberá …
- **Opcional:** Donde <característica>, el sistema deberá …

---

## Fase 1 — Backend: refresco de la foto

### T1.1. Método de refresco

- **T1.1-R1** (Evento) Cuando se refresque la cartera de una solicitud con `clientId`, el sistema deberá consultar cartera con `fresh: true`, sin usar el caché de 2 minutos.
- **T1.1-R2** (Evento) Cuando la consulta tenga éxito, el sistema deberá guardar `carteraHasOverdue` con el resultado, `carteraCheckFailed = false` y `carteraCheckedAt` con la fecha actual.
- **T1.1-R3** (No deseado) Si la consulta falla (`checkFailed`), entonces el sistema deberá guardar `carteraCheckFailed = true` y conservar los valores anteriores de `carteraHasOverdue` y `carteraCheckedAt`.
- **T1.1-R4** (No deseado) Si la solicitud no tiene `clientId`, entonces el sistema no deberá consultar Siesa ni modificar la foto.
- **T1.1-R5** (No deseado) Si la solicitud está en `CERRADA` o `RECHAZADA`, entonces el sistema no deberá consultar Siesa ni modificar la foto.
- **T1.1-R6** (Ubicuo) El refresco no deberá modificar `status`, `statusReason`, `statusChangedAt`, `statusChangedBy` ni `carteraOverdueApproved`, ni enviar notificaciones.
- **T1.1-R7** (No deseado) Si el cliente no se encuentra en Siesa (`found: false`), entonces el sistema no deberá sobrescribir `carteraHasOverdue`.

### T1.2. Endpoint de refresco

- **T1.2-R1** (Ubicuo) El sistema deberá exponer `POST /api/waste-requests/:id/refresh-cartera` protegido con `wasteRequest:update`.
- **T1.2-R2** (Evento) Cuando se invoque el endpoint, el sistema deberá devolver la solicitud con la foto actualizada, dentro del envelope `ApiResponseDto` habitual.
- **T1.2-R3** (No deseado) Si la solicitud no pertenece a la organización activa, entonces el sistema deberá responder 404, igual que `findOne`.
- **T1.2-R4** (No deseado) Si el usuario no tiene `wasteRequest:update`, entonces el sistema deberá responder 403.

### T1.3. Write-through en flujos existentes

- **T1.3-R1** (Evento) Cuando se consulte `GET :id/cartera-status`, el sistema deberá guardar el resultado en la solicitud con el método de T1.1 y seguir devolviendo `{ hasOverdue, checkFailed }` con el mismo formato.
- **T1.3-R2** (Evento) Cuando se ejecute `confirmScheduling`, el sistema deberá guardar el resultado de cartera en la solicitud antes de evaluar si lanza el 409 por cartera vencida.
- **T1.3-R3** (Ubicuo) El 409 "Cliente con cartera pendiente en Siesa. No se puede programar el servicio." deberá conservar su condición y mensaje.
- **T1.3-R4** (Ubicuo) `create`, `revalidateClient`, `decideCartera`, `generateQuote`, `applyClientDecision` y `changeStatus` no deberán cambiar de comportamiento.

---

## Fase 2 — Frontend: pestaña Historial

### T2.1. Sección Cartera

- **T2.1-R1** (Estado) Mientras `carteraHasOverdue` sea verdadero y `carteraCheckFailed` falso, la sección Cartera deberá mostrar el estado "Vencida" de forma destacada.
- **T2.1-R2** (Estado) Mientras `carteraHasOverdue` sea falso y `carteraCheckFailed` falso, la sección deberá mostrar "Al día".
- **T2.1-R3** (Estado) Mientras `carteraCheckFailed` sea verdadero, la sección deberá mostrar "No se pudo verificar" junto con el último dato válido y su fecha, y no deberá mostrar "No" como si fuera una verificación exitosa.
- **T2.1-R4** (Estado) Mientras exista `carteraCheckedAt`, la sección deberá mostrar la fila "Última verificación" con fecha y hora en formato `es-CO`.
- **T2.1-R5** (Estado) Mientras exista `carteraCheckedAt`, la pestaña Historial deberá mostrarse aunque `carteraHasOverdue` sea `null`.
- **T2.1-R6** (Ubicuo) "Aprobada pese a cartera" deberá seguir mostrándose cuando `carteraOverdueApproved` sea verdadero.

### T2.2. Botón "Verificar ahora"

- **T2.2-R1** (Donde) Donde el usuario tenga `can('wasteRequest', 'update')` y la solicitud tenga `clientId` y no esté en estado final, la sección Cartera deberá mostrar el botón "Verificar ahora".
- **T2.2-R2** (Evento) Cuando el usuario pulse "Verificar ahora", el sistema deberá llamar a `POST :id/refresh-cartera`, mostrar un indicador de carga y deshabilitar el botón hasta recibir la respuesta.
- **T2.2-R3** (Evento) Cuando el refresco termine con éxito, el sistema deberá actualizar la solicitud mostrada e invalidar las consultas de solicitudes para que el badge "Cartera" y la columna de bloqueadas de la lista reflejen el dato nuevo.
- **T2.2-R4** (No deseado) Si la llamada falla por error de red o del servidor, entonces el sistema deberá mostrar un mensaje de error y conservar el dato mostrado.
- **T2.2-R5** (No deseado) Si el usuario no tiene `wasteRequest:update`, entonces el sistema no deberá mostrar el botón.

### T2.3. Refresco automático y alerta

- **T2.3-R1** (Evento) Cuando el usuario con `wasteRequest:update` abra el detalle de una solicitud con `clientId` fuera de estado final, el sistema deberá disparar el refresco una sola vez por apertura.
- **T2.3-R2** (Ubicuo) El detalle deberá mostrarse de inmediato con la foto guardada y actualizarse cuando llegue la respuesta, sin bloquear la vista.
- **T2.3-R3** (No deseado) Si el usuario no tiene `wasteRequest:update`, entonces el sistema no deberá disparar el refresco automático.
- **T2.3-R4** (Estado) Mientras el dato indique cartera vencida y el estado de la solicitud no sea `BLOQUEADA`, la sección Cartera deberá mostrar una alerta indicando que el estado de la solicitud no cambió.
- **T2.3-R5** (Ubicuo) El refresco automático no deberá cambiar el estado, el motivo ni las acciones disponibles de la solicitud.

---

## Fase 3 — Pruebas

### T3.1. Pruebas unitarias del servicio

- **T3.1-R1** (Ubicuo) Deberá existir una prueba para cada caso de T1.1: vencida, al día, falla de Siesa, sin `clientId`, estado final y cliente no encontrado.
- **T3.1-R2** (Ubicuo) Deberá existir una prueba que verifique que el refresco no modifica `status` ni `statusReason`.
- **T3.1-R3** (Ubicuo) Deberá existir una prueba de que `checkCarteraForScheduling` guarda la foto y de que `confirmScheduling` la guarda antes de lanzar el 409.

---

## Fase 4 — Verificación

### T4.1. Tipos, lint y pruebas

- **T4.1-R1** (Ubicuo) `pnpm check-types`, `pnpm lint` y `pnpm --filter api test` deberán pasar sin errores nuevos.

### T4.2. Revisión manual

- **T4.2-R1** (Evento) Cuando el usuario revise una solicitud de un cliente con cartera vencida, el botón, la falla de Siesa y un usuario sin permiso, los criterios de aceptación 1 a 12 del spec deberán cumplirse.
