# Plan: Flota propia del cliente

Spec: [spec.md](./spec.md) · Requisitos: [tasks.md](./tasks.md)

## Fase 1 — Datos
- [x] 1.1 Migración: `client_id` en vehículos y conductores, `drivers.email` opcional, índice único de documento por propietario, `reference_waste_request_id` en servicios y datos de entrega en la solicitud.
- [x] 1.2 Tipos y esquemas en `@repo/shared` (flota del cliente, entrega en planta, aceptación, entrega adicional y recurrente, llegada a báscula).
- [x] 1.3 Avisos a conductores tolerantes a `email` nulo.

## Fase 2 — Mi flota
- [x] 2.1 API del portal: CRUD de vehículos y conductores del cliente.
- [x] 2.2 Portal: "Mi flota" con tablas y formularios.
- [x] 2.3 Interno: pestaña "Flota" en el cliente, filtro de propietario en Vehículos y Conductores y exclusión de la flota de clientes en la programación interna.

## Fase 3 — Solicitud sin recogida
- [x] 3.1 Paso "Entrega en planta" en el asistente (portal e interno) y datos en la solicitud.
- [x] 3.2 Contrato de disposición final con las placas elegidas.
- [x] 3.3 Confirmación de la entrega al aceptar en el portal, programación automática (también tras revalidación) y reprogramación interna.

## Fase 4 — Entregas del cliente
- [x] 4.1 API: entrega adicional y ruta fija del cliente, con validación de contrato vigente y correo al equipo comercial.
- [x] 4.2 Portal: "Programar entrega" y "Programar entregas recurrentes" en "Mis servicios", y pausar/terminar la ruta.

## Fase 5 — Báscula
- [x] 5.1 "Registrar llegada" en la consulta de placa: servicios de hoy o atrasados a `PENDIENTE_INGRESO`, manifiesto opcional, recolección con cantidades declaradas y apertura del viaje.
- [x] 5.2 Texto "Entrega pendiente" en atrasos de entregas del cliente.

## Fase 6 — Verificación
- [x] 6.1 `pnpm check-types`, `pnpm --filter api test` (actualizando las pruebas existentes afectadas) y lint de los archivos tocados sin errores.
- [ ] 6.2 Revisión manual del usuario: criterios de aceptación 1–9.
