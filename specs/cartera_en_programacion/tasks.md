# Requisitos EARS por tarea — Aviso de cartera vencida al programar servicios

Spec: [`spec.md`](./spec.md) · Plan: [`plan.md`](./plan.md)

Cada tarea del plan tiene aquí sus requisitos verificables en notación EARS. Una tarea se da por hecha cuando todos sus requisitos se cumplen.

Plantillas usadas:

- **Ubicuo:** El sistema deberá …
- **Evento:** Cuando <evento>, el sistema deberá …
- **Estado:** Mientras <estado>, el sistema deberá …
- **No deseado:** Si <condición>, entonces el sistema deberá …
- **Opcional:** Donde <característica>, el sistema deberá …

---

## Fase 1 — Backend: estado de cartera por cliente

### T1.1. Método de servicio

- **T1.1-R1** (Evento) Cuando se consulte la cartera de un cliente de la organización activa, el sistema deberá consultar el estado de cuenta en Siesa y devolver `hasOverdue` según `hasOverdueBalance`.
- **T1.1-R2** (Ubicuo) El resultado deberá contener únicamente `hasOverdue` y `checkFailed`, sin facturas, saldos ni días de mora.
- **T1.1-R3** (No deseado) Si la consulta a Siesa falla, entonces el sistema deberá devolver `checkFailed = true` y `hasOverdue = false` sin lanzar error.
- **T1.1-R4** (No deseado) Si el cliente no existe o pertenece a otra organización, entonces el sistema deberá lanzar `NotFoundException` con el mensaje "Cliente no encontrado.".
- **T1.1-R5** (Ubicuo) El método no deberá escribir en base de datos ni modificar solicitudes.

### T1.2. Endpoint

- **T1.2-R1** (Ubicuo) El sistema deberá exponer `GET /api/siesa/clients/:clientId/cartera-status` dentro del envelope `ApiResponseDto` habitual.
- **T1.2-R2** (Evento) Cuando un usuario autenticado con organización activa invoque el endpoint, el sistema deberá responder aunque no tenga `siesa:read`.
- **T1.2-R3** (No deseado) Si no hay sesión u organización activa, entonces el sistema deberá rechazar la petición igual que el resto de `SiesaController`.
- **T1.2-R4** (Ubicuo) `GET clients/:clientId/account-statement` y `GET clients/sync` deberán conservar su permiso y comportamiento.

---

## Fase 2 — Frontend: aviso en formularios

### T2.1. Hook

- **T2.1-R1** (Ubicuo) `useClientCartera(clientId)` deberá vivir en `features/scheduling/integration/` y consumir `GET /api/siesa/clients/:clientId/cartera-status`.
- **T2.1-R2** (No deseado) Si `clientId` está vacío, entonces el hook no deberá hacer la petición.
- **T2.1-R3** (Ubicuo) La clave de consulta deberá incluir el `clientId` para que cambiar de cliente consulte de nuevo.
- **T2.1-R4** (No deseado) Si la petición falla por error de red o 404, entonces el hook no deberá bloquear ni romper el formulario.

### T2.2. Componente de aviso

- **T2.2-R1** (Estado) Mientras `hasOverdue` sea verdadero, el componente deberá mostrar un mensaje destacado indicando que el cliente tiene cartera vencida en Siesa.
- **T2.2-R2** (Estado) Mientras `checkFailed` sea verdadero, el componente deberá mostrar un mensaje neutro "No se pudo verificar la cartera", distinto del de vencida.
- **T2.2-R3** (Estado) Mientras la consulta carga o el cliente esté al día, el componente no deberá renderizar nada.
- **T2.2-R4** (Ubicuo) El mensaje deberá ser informativo y no deshabilitar ningún botón.
- **T2.2-R5** (Ubicuo) El componente deberá usar `Alert` de shadcn con colores del tema y ser legible en modo claro y oscuro.

### T2.3. Servicio puntual (crear y editar)

- **T2.3-R1** (Estado) Mientras haya un cliente seleccionado en `ScheduledServiceForm`, el formulario deberá mostrar el aviso de cartera bajo el selector de cliente.
- **T2.3-R2** (Evento) Cuando el usuario pulse "Cambiar" y elija otro cliente, el formulario deberá mostrar el aviso del nuevo cliente.
- **T2.3-R3** (Estado) Mientras el servicio de `ScheduledServiceEditForm` tenga `clientId`, el formulario deberá mostrar el aviso, incluso con el cliente bloqueado.
- **T2.3-R4** (Ubicuo) La validez del formulario, el guardado y el toast de asignación deberán permanecer sin cambios.

### T2.4. Ruta fija

- **T2.4-R1** (Estado) Mientras una parada tenga cliente con cartera vencida, `FixedRouteForm` deberá mostrar el aviso en la fila de esa parada.
- **T2.4-R2** (Estado) Mientras al menos una parada tenga cartera vencida, el formulario deberá mostrar sobre la lista un resumen con la cantidad de paradas afectadas.
- **T2.4-R3** (Evento) Cuando el usuario quite una parada, el formulario deberá quitar su aviso y actualizar el resumen.
- **T2.4-R4** (Ubicuo) El botón Guardar, el orden de paradas, el editor de ubicación y la aplicación de recurrencia deberán permanecer sin cambios.
- **T2.4-R5** (No deseado) Si una parada no puede verificarse, entonces el formulario no deberá contarla en el resumen de cartera vencida.

---

## Fase 3 — Pruebas

### T3.1. Pruebas unitarias del servicio

- **T3.1-R1** (Ubicuo) Deberá existir una prueba para cada caso de T1.1: vencida, al día, falla de Siesa y cliente inexistente o de otra organización.
- **T3.1-R2** (Ubicuo) Deberá existir una prueba que verifique que el resultado no incluye filas del estado de cuenta.

---

## Fase 4 — Verificación

### T4.1. Tipos, lint y pruebas

- **T4.1-R1** (Ubicuo) `pnpm check-types`, `pnpm lint` y `pnpm --filter api test` deberán pasar sin errores nuevos.

### T4.2. Revisión manual

- **T4.2-R1** (Evento) Cuando el usuario revise un servicio puntual, su edición y una ruta fija con clientes con cartera vencida, al día y con Siesa caído, los criterios de aceptación 1 a 10 del spec deberán cumplirse.
