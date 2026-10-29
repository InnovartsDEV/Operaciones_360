# Plan: campo de cantidad ampliado en la solicitud de recolección

Spec: [spec.md](./spec.md)

## Fase 1 — Ampliar campo y columna
- [x] 1.1 Ampliar el ancho del `Input` de cantidad en `WasteDetailStep.tsx` para que el número se vea completo.
- [x] 1.2 Ajustar el `min-w` de la columna Cantidad para acomodar el input ampliado y el select de unidad sin romper las demás columnas.

## Fase 2 — Ancho de la página
- [x] 2.1 Cambiar el contenedor de `max-w-3xl` a `max-w-6xl` en `routes/waste-requests_.new.tsx` y `routes/waste-requests_.$id.edit.tsx`.

## Fase 3 — Resumen según transporte
- [x] 3.1 En `WasteDetailStep.tsx`, mostrar el input Viajes, "Usar automático" y la línea de cálculo solo si `requiresTransport` está activo; con el checkbox apagado mostrar solo Cantidad total y Suma de tarifas.
- [x] 3.2 Al desmarcar "Requiere que RCH transporte", limpiar `manualTrips`.

## Fase 4 — Verificación
- [x] 4.1 `pnpm check-types` y `pnpm --filter web lint` sin errores.
- [x] 4.2 Revisión manual del usuario: criterios de aceptación 1–12 en crear y editar solicitud, escritorio y móvil, y formulario público sin cambios.
