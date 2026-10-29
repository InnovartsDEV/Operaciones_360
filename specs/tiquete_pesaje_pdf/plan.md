# Plan: tiquete de pesaje en PDF

Spec: [spec.md](./spec.md)

## Fase 1 — Modelo y consecutivo
- [x] 1.1 Agregar `ticketNumber` a `DisposalTrip` y el contador por organización en Prisma, con migración, y exponer `ticketNumber` en el esquema compartido `DisposalTrip`.
- [x] 1.2 Asignar el consecutivo de forma atómica al registrar la entrada.

## Fase 2 — Generación del PDF (API)
- [x] 2.1 Servicio de aplicación que arma los datos del tiquete (viaje, entries, cliente/NIT, vehículo, tipo y capacidad, conductor, residuos, orígenes, destino, observaciones) con asignación diferida del número en viajes previos.
- [x] 2.2 Puerto y adaptador que renderizan el PDF con el diseño de la imagen de referencia (sin QR, ancho en constante única).
- [x] 2.3 Endpoint `GET /api/weighing/trips/:id/ticket?stage=entry|exit` con permiso, validaciones de estado y respuesta `application/pdf`.

## Fase 3 — Web
- [x] 3.1 Utilidad para pedir el PDF como `Blob` con sesión y abrirlo en una pestaña, con manejo de ventana bloqueada.
- [x] 3.2 Abrir el tiquete automáticamente tras registrar la entrada y la salida, con reintento si falla.
- [x] 3.3 Botones de reimpresión de entrada y salida en el detalle del viaje.

## Fase 4 — Verificación
- [x] 4.1 Pruebas unitarias nuevas y `pnpm check-types`, `pnpm --filter api test`, `pnpm --filter web lint` sin errores.
- [ ] 4.2 Revisión manual del usuario: criterios de aceptación 1–10, incluida impresión real.
