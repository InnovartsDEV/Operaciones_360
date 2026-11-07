# Generadores del cliente

## Historia de usuario

Un cliente puede ser él mismo el generador de sus residuos o traer residuos de varios generadores (por ejemplo, un gestor que recoge en varias empresas). Un mismo generador puede trabajar con varios clientes. Hoy el generador es un texto libre en la solicitud y en la báscula, sin catálogo ni relación con el cliente. Se necesita registrar los generadores, asociarlos a los clientes (muchos a muchos), elegirlos en la solicitud y en la báscula, y que el tiquete y los reportes muestren el generador real de cada residuo.

## Contexto técnico (estado actual)

- **Solicitud**: `WasteRequest.isWasteGenerator` (casilla "Generador de residuos — Marca si el solicitante es generador directo de residuos") y `WasteRequest.wasteGeneratorName` (texto libre, obligatorio si se marca la casilla). Paso "Datos del solicitante" del asistente (`RequesterStep.tsx`), validación en `waste-request-validation.ts`, edición en `WasteRequestEditForm.tsx`. La herramienta de IA crea solicitudes con `isWasteGenerator: false`. Ningún otro flujo (cotización, contrato, tiquete) lee esos campos.
- **Báscula**: cada residuo que ingresa es un `DisposalTripEntry` con `generatorName` (texto obligatorio) y `generatorDocument` (texto opcional). `WeighingEntryForm.tsx` lo llena por defecto con el nombre y documento del cliente del servicio (`packages/shared/src/lib/weighing.ts`). Se muestra en el tiquete PDF (`ticket-data.ts`), la exportación (`disposal-trip-export.service.ts`, columna `generador`), la consulta de placa, el detalle de pesaje del portal (`portal/pesajes.$tripId.tsx`) y los mensajes de validación de residuos.
- **Clientes**: `Client` con `document`/`documentNumber`; tipos de documento como parámetros (`WASTE_REQUEST_CATALOG_CODES.documentType`).
- **Portal**: `/portal` con "Mis servicios", "Mi flota", "Mis solicitudes"; acceso con `@Roles(['client'])` limitado a los `ClientPortalAccount` del usuario.

## Decisiones confirmadas

| Tema | Decisión |
|---|---|
| Relación | Muchos a muchos: un cliente tiene muchos generadores y un generador puede estar en varios clientes |
| Datos del generador | Nombre o razón social, tipo de documento y número de documento |
| Quién los gestiona | El cliente desde el portal y Bioger desde la ficha del cliente |
| Solicitud | Uno o varios generadores por solicitud, elegidos de los generadores del cliente; el propio cliente aparece como opción. Reemplaza la casilla y el texto libre actuales |
| Báscula | El generador de cada residuo se elige de la lista de generadores del cliente; si llega uno nuevo, el operador lo crea ahí mismo y queda asociado al cliente |

## Decisiones adicionales (a validar si no convienen)

- **Datos**:
  - Tabla `generadores` por organización: nombre, tipo de documento (parámetro), número de documento normalizado (mismo criterio que el documento del cliente), activo. Único por (organización, tipo, número).
  - Tabla `cliente_generador` (cliente, generador), única por par.
  - Tabla `waste_request_generador` (solicitud, generador), única por par.
  - `DisposalTripEntry.generatorId` (opcional, referencia). Se **conservan** `generatorName` y `generatorDocument` como copia de lo que había al pesar, para que el tiquete y los reportes no cambien si después se edita el generador.
  - Se eliminan `isWasteGenerator` y `wasteGeneratorName` de la solicitud (no hay datos que conservar).
- **El cliente como generador**: la lista de generadores de un cliente siempre muestra primero al propio cliente ("<nombre> — el mismo cliente"). Al elegirlo por primera vez se crea (o reutiliza, si ya existe ese documento) un generador con el nombre y documento del cliente y se asocia.
- **Sin duplicados**: al agregar un generador con un documento que ya existe en la organización (de otro cliente), se reutiliza ese generador y solo se asocia; no se crea otro. El nombre que queda es el que ya estaba registrado.
- **Editar y quitar**:
  - El cliente puede agregar generadores y quitarlos de su lista (desasociar); no puede editar nombre ni documento, porque el generador puede ser compartido.
  - Bioger puede agregar, quitar, editar nombre/documento y activar o desactivar generadores desde la ficha del cliente (permiso `client:update`).
  - Quitar un generador de un cliente no afecta solicitudes ni pesajes anteriores.
- **Solicitud**:
  - En el paso "Datos del solicitante", la sección "Generador de residuos" pasa a **"Generadores"**: selección múltiple de los generadores activos del cliente (el propio cliente incluido) y botón **"Agregar generador"** (nombre, tipo y número de documento) que lo crea o reutiliza y lo asocia al cliente. Al menos uno es obligatorio.
  - Se guarda en la solicitud y se muestra en el detalle (interno y portal).
  - La herramienta de IA usa por defecto al propio cliente como generador.
- **Báscula**:
  - En cada residuo, el campo "Generador" pasa a ser una lista con buscador: primero los generadores de la solicitud del servicio, luego los demás del cliente. Por defecto se preselecciona el generador de la solicitud si es uno solo; si no, el propio cliente.
  - "Nuevo generador" abre un formulario corto (nombre, tipo y número de documento) que lo crea o reutiliza y lo asocia al cliente del servicio.
  - Se elimina el campo de texto "Documento del generador (opcional)": el documento sale del generador elegido.
- **Portal**: nueva sección **"Mis generadores"** en el menú, con la lista, "Agregar generador" y "Quitar".

## Fuera de alcance

- Varias sedes o direcciones por generador.
- Validar el generador contra la autoridad ambiental o Siesa.
- Cambiar el generador de pesajes ya registrados.

## Criterios de aceptación

1. Desde la ficha del cliente (interno) y desde "Mis generadores" (portal) se puede agregar un generador con nombre, tipo y número de documento; queda asociado al cliente.
2. Agregar un generador con un documento que ya existe en la organización lo asocia sin duplicarlo, y aparece en ambos clientes.
3. El propio cliente aparece siempre como opción de generador.
4. El asistente de solicitud exige al menos un generador, permite elegir varios y agregar uno nuevo; el detalle de la solicitud los muestra.
5. En báscula, el generador de cada residuo se elige de la lista del cliente (primero los de la solicitud) y se puede crear uno nuevo que queda asociado al cliente.
6. El tiquete, la exportación, la consulta de placa y el detalle de pesaje del portal muestran nombre y documento del generador elegido.
7. Quitar un generador de un cliente no cambia solicitudes ni pesajes anteriores.
