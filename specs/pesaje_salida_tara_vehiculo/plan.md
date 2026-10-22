# Plan: Pesaje de salida opcional y tara por vehículo

Spec: [spec.md](./spec.md) · Requisitos: [tasks.md](./tasks.md)

## Fase 1 — Datos
- [x] 1.1 Migración: renombrar a `requires_exit_weighing`, agregar `tare_weight` al vehículo y `tare_weight` + `net_weight_method` al viaje, con la carga inicial.
- [x] 1.2 Tipos y esquemas en `@repo/shared` (vehículo con validación de tara, pesaje y portal con tara y método).

## Fase 2 — Vehículo
- [x] 2.1 API: entidad, repositorio, servicio y herramienta de IA con `requiresExitWeighing` y `tareWeight`.
- [x] 2.2 Web: `VehicleForm` (Sí/No, tara, validación) y aviso "Falta tara" / "Sin pesaje de salida" en la lista.

## Fase 3 — Pesaje (API)
- [x] 3.1 Entrada: método y tara congelados en el viaje, bloqueo sin tara, neto = entrada − tara, validación entrada ≥ tara.
- [x] 3.2 Descarga: finaliza los viajes `ENTRADA_TARA`; salida: rechaza esos viajes con 409.
- [x] 3.3 Sin rama "no pasa por báscula" en `recordCollection` y `ScheduledServicesService`.

## Fase 4 — Reportes y vistas
- [x] 4.1 Tiquete PDF y exportación XLSX con tara y método.
- [x] 4.2 Báscula (`WeighingTab`, formularios, consulta de placa) y portal del conductor.
- [x] 4.3 Resumen del pesaje en el portal de clientes.

## Fase 5 — Verificación
- [x] 5.1 `pnpm check-types`, `pnpm --filter api test` (actualizando las pruebas existentes afectadas) y lint de los archivos tocados sin errores.
- [ ] 5.2 Revisión manual del usuario: criterios de aceptación 1–8.
