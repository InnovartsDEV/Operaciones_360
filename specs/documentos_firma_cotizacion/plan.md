# Plan: configuración simple de documentos para firmar en la cotización

Spec: [spec.md](./spec.md)

## Fase 1 — Utilidades
- [x] 1.1 Crear `apps/web/src/lib/quote-signable-documents.ts`: filtro de parámetros `DOCUMENTO_REQUERIDO` firmables, mapeo a fila, construcción de `attributes` al guardar y generador de código desde el nombre.

## Fase 2 — Formulario
- [x] 2.1 Crear `apps/web/src/components/forms/QuoteSignableDocumentForm.tsx` (nombre, plantilla vía `attribute-files`, obligatorio; crear/editar con reintento de código duplicado; invalidación de caché).

## Fase 3 — Pantalla
- [x] 3.1 `waste-requests_.settings.tsx`: guard por `manageNotificationSettings` o `parameter:update`, breadcrumb "Configuración", ocultar Notificaciones sin permiso.
- [x] 3.2 Tarjeta "Documentos para firmar en la cotización": tabla, ayuda, botón agregar, `RowActions` (editar, activar/desactivar, eliminar con confirmación), avisos "Sin plantilla" y "También se pide al solicitar".

## Fase 4 — Verificación
- [x] 4.1 `pnpm check-types` y `pnpm --filter web lint` sin errores nuevos.
- [ ] 4.2 Revisión manual del usuario: criterios de aceptación 1–9.
