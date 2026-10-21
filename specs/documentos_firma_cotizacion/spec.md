# Configuración simple de documentos para firmar en la cotización

## Historia de usuario

Como administrador de la organización quiero configurar en una sola pantalla los documentos que el cliente debe **descargar, firmar y volver a subir** al autorizar una cotización (ej. contrato, autorización de datos), indicando solo el nombre, la plantilla y si es obligatorio, sin tener que entender los atributos técnicos de Parámetros (`¿Cuándo se pide?`, `¿Dónde se ve?`, `maxFiles`).

## Contexto técnico (estado actual)

- Hoy se configura en **Parámetros → "Documentos que pide al cliente"** (`DOCUMENTO_REQUERIDO`) creando un parámetro con:
  - `cuando = COTIZACION_OBLIGATORIO` (bloquea "Aceptar") o `COTIZACION_OPCIONAL`.
  - `url` (atributo FILE, "Archivo para descargar y firmar") con la plantilla.
  - `maxFiles` opcional.
- El backend ya soporta el flujo completo:
  - `QuoteAuthorizationDocumentsService` expone `quoteDocumentCatalog` / `optionalDocumentCatalog` con `templateUrl`.
  - Enlace público `/cotizacion/$token` y portal `/portal/$id` muestran "Descargar" + "Cargar" (`components/quote/QuoteDocumentRow.tsx`, `PortalQuoteDocumentsSection.tsx`).
  - Al aceptar exige los obligatorios (400 si faltan).
- Endpoints reutilizables (`parameters.controller.ts`):
  - `GET /api/parameters` (filtro por tipo), `POST /api/parameters`, `PATCH /api/parameters/:id`, `PATCH /api/parameters/:id/active`, `DELETE /api/parameters/:id`.
  - `POST /api/parameters/attribute-files` (multer `file`) para subir la plantilla y obtener la ruta que va en `attributes.url`.
  - Permisos `parameter:create|update|delete|toggleActive`.
- Pantalla de configuración existente de solicitudes: `apps/web/src/routes/waste-requests_.settings.tsx` (hoy solo "Notificaciones de validación de cliente", gateada por `wasteRequest:manageNotificationSettings`).

## Problema

La configuración actual es confusa: hay dos tipos de parámetro parecidos ("pide" vs. "entrega"), seis opciones de `¿Cuándo se pide?` y un campo de archivo cuyo propósito no es evidente. El usuario no sabe dónde ni cómo dejar un documento para firmar.

## Decisiones confirmadas

| Tema | Decisión |
|---|---|
| Enfoque | Pantalla dedicada "Documentos para firmar en la cotización", no se modifica el formulario genérico de Parámetros |
| Campos visibles | Nombre, plantilla (archivo), obligatorio sí/no |

## Decisiones adicionales (a validar si no convienen)

- **Sin cambios de backend ni de modelo**: la pantalla es una vista simplificada sobre parámetros `DOCUMENTO_REQUERIDO`. Mapeo:
  - Obligatorio → `cuando = COTIZACION_OBLIGATORIO`.
  - Opcional → `cuando = COTIZACION_OPCIONAL`.
  - `maxFiles = 1` fijo (el cliente reemplaza al volver a subir).
  - `url` = plantilla subida por `POST /api/parameters/attribute-files`.
- **Código automático**: se genera desde el nombre (mayúsculas, sin tildes, espacios → `_`, ej. "Contrato de servicio" → `CONTRATO_DE_SERVICIO`). Si el API responde código duplicado, se agrega sufijo numérico y se reintenta una vez; si vuelve a fallar se muestra el error. El código no se edita después.
- **Qué lista**: parámetros activos e inactivos de `DOCUMENTO_REQUERIDO` con `cuando ∈ {COTIZACION_OBLIGATORIO, COTIZACION_OPCIONAL}`. Los que tienen `AMBOS_OPCIONAL` (ej. Política de datos, Datacrédito) también se piden al autorizar; se listan con etiqueta "También se pide al solicitar" y al editarlos desde aquí se conserva su `cuando` si se marca opcional.
- **Plantilla obligatoria al crear**: el propósito de la pantalla es "descargar y firmar"; sin plantilla no se puede guardar. Documentos ya existentes sin plantilla se muestran con aviso "Sin plantilla — el cliente no podrá descargarlo".
- **Ubicación**: nueva tarjeta en `waste-requests_.settings.tsx`, debajo de Notificaciones. El título del breadcrumb pasa de "Notificaciones" a "Configuración". La tarjeta se muestra si el miembro tiene `parameter:update` o `parameter:create`; el guard de la ruta pasa a permitir la entrada con `wasteRequest:manageNotificationSettings` **o** `parameter:update`, y la tarjeta de Notificaciones se oculta sin el primero.
- **Acciones por fila** (`RowActions`): Editar, Activar/Desactivar, Eliminar (con diálogo de confirmación). Respetan `parameter:update|toggleActive|delete`.
- **Formulario** en `components/forms/QuoteSignableDocumentForm.tsx`, dentro de `Dialog` propio de la página (patrón CRUD form extraction).
- **Ayuda contextual**: texto corto en la tarjeta: "El cliente verá estos documentos al abrir la cotización: los descarga, los firma y los sube. Si es obligatorio, no podrá aceptar la cotización sin subirlo."
- **Parámetros genéricos**: sin cambios; un parámetro creado aquí sigue visible y editable en Parámetros.
- **Caché**: tras crear/editar/eliminar se invalidan las consultas de parámetros y de catálogos de solicitudes.

## Alcance funcional

### 1. UI
- Tarjeta "Documentos para firmar en la cotización" en la configuración de solicitudes, con tabla (nombre, plantilla descargable, obligatorio/opcional, estado, acciones) y botón "Agregar documento para firmar".
- Formulario crear/editar con nombre, carga de plantilla (PDF, Word) e interruptor "Obligatorio para aceptar la cotización".
- Ajuste de guard/breadcrumb de la ruta.

### 2. Utilidades
- Helper de mapeo parámetro ↔ fila (`obligatorio`, `templateUrl`, `alsoAtIntake`) y generador de código desde el nombre en `apps/web/src/lib/`.

## Fuera de alcance
- Cambios en el flujo del cliente (enlace público / portal), en el backend o en el esquema.
- Documentos que el personal sube por solicitud (`DOCUMENTO_ENTREGABLE` / `POR_SOLICITUD`, ej. contrato personalizado).
- Documentos pedidos al solicitar (`SOLICITUD_*`).
- Firma electrónica dentro de la plataforma.
- Rediseño del formulario genérico de Parámetros.

## Criterios de aceptación
1. Un admin entra a Configuración de solicitudes y ve la tarjeta con los documentos para firmar existentes.
2. Crea un documento con nombre, plantilla y "obligatorio"; el cliente lo ve en la cotización con "Descargar" y "Cargar", y no puede aceptar sin subirlo.
3. Crea uno opcional; el cliente puede aceptar sin subirlo.
4. Sin plantilla, el botón Guardar está deshabilitado.
5. Editar nombre, plantilla u obligatoriedad se refleja en la cotización sin tocar Parámetros.
6. Desactivar o eliminar quita el documento de las cotizaciones nuevas.
7. Un miembro sin permisos de parámetros no ve la tarjeta ni las acciones.
8. El parámetro creado aparece en Parámetros → "Documentos que pide al cliente" con `cuando` correcto.
9. Dos documentos con el mismo nombre no rompen: el segundo recibe código con sufijo.

## Archivos impactados (referencia)
- `apps/web/src/routes/waste-requests_.settings.tsx`
- `apps/web/src/routes/waste-requests.tsx` (el botón de configuración también se muestra con `parameter:update`)
- `apps/web/src/components/QuoteSignableDocumentsCard.tsx` (nuevo)
- `apps/web/src/components/forms/QuoteSignableDocumentForm.tsx` (nuevo)
- `apps/web/src/lib/quote-signable-documents.ts` (nuevo)

## Verificación
- `pnpm check-types`, `pnpm --filter web lint`.
- Revisión manual del usuario: criterios 1–9.
