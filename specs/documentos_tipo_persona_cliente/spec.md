# Documentos del cliente según tipo de persona (natural / jurídica)

## Problema

A una persona natural se le piden como obligatorios la Cámara de Comercio, la cédula del representante legal y otros documentos que solo aplican a personas jurídicas. Hoy no hay forma de distinguirlas: los documentos del catálogo `DOCUMENTO_REQUERIDO` tienen un solo atributo `cuando` que aplica igual a todos los clientes.

## Historia de usuario

- Como administrador, quiero marcar en cada cliente si es persona natural o jurídica.
- Como administrador, quiero configurar en cada documento del cliente un "cuándo" distinto para persona natural y para persona jurídica (por ejemplo, Cámara de Comercio obligatoria para jurídica y opcional o no solicitada para natural).
- Como cliente persona natural, quiero que al solicitar un servicio o autorizar una cotización solo me pidan los documentos que me aplican.

## Contexto técnico (estado actual)

- Los documentos que se piden al cliente son parámetros del tipo `DOCUMENTO_REQUERIDO` (`DOCUMENT_CATALOG_CODES.clientDocument`), con el atributo SELECT `cuando` (`SOLICITUD_OBLIGATORIO`, `SOLICITUD_OPCIONAL`, `COTIZACION_OBLIGATORIO`, `COTIZACION_OPCIONAL`, `AMBOS_OPCIONAL`, `INTERNO`). Se editan en la pantalla genérica de parámetros.
- `deriveDocumentCatalogs` (`waste-requests/application/document-catalogs.ts`) reparte esos parámetros en `requiredDocument` y `requiredQuoteDocument` según `cuando`, y calcula las banderas `requiredAtIntake`/`supportDocument`/`visibleInQuote`. El RUT siempre queda en `SOLICITUD_*` (`applyRutGuard`).
- Al solicitar: `resolveRequiredDocumentCodes` (`waste-requests.service.ts`) pide todos los obligatorios si el cliente no está verificado en Siesa, y solo el RUT si está verificado. Lo usan `precheck` y `submit`.
- Al autorizar la cotización: `QuoteAuthorizationDocumentsService` usa `requiredQuoteDocumentCodes`/`optionalQuoteDocumentCodes`.
- En web, `isSupportDocument`, `quote-signable-documents.ts`, `WasteRequestWizard`, `WasteRequestDocumentsPanel` y `WasteRequestEditDocuments` leen las banderas derivadas del catálogo.
- `Client` no tiene tipo de persona. Los clientes se crean desde `/clients` (`ClientForm`), el registro del portal (`/portal/registro`), la herramienta del asistente IA y la sincronización con Siesa.

## Conceptos confirmados (2026-12-11)

| Concepto | Decisión |
|---|---|
| Tipo de persona | Campo nuevo en el cliente: `NATURAL` o `JURIDICA` |
| Configuración | Cada documento tiene un "cuándo" para persona natural y otro para persona jurídica |
| Clientes sin tipo | Existentes, sincronizados desde Siesa o creados sin elegirlo: se tratan como **jurídica** (se les pide lo mismo que hoy) |
| Clientes verificados en Siesa | Se mantiene la regla actual: al solicitar solo se pide el RUT |

## Decisiones adicionales (a validar si no convienen)

- **Atributo nuevo, no reemplazo:** el atributo actual `cuando` pasa a ser el de persona jurídica (solo cambia su etiqueta a "¿Cuándo se pide? (persona jurídica)"). Se agrega `cuandoPersonaNatural` (SELECT, mismas opciones más "No se pide"). Si está vacío, la persona natural usa el mismo `cuando`. Así toda la configuración actual sigue igual.
- **"No se pide":** valor nuevo `NO_APLICA`, solo válido en `cuandoPersonaNatural`. El documento no aparece para la persona natural (ni obligatorio ni opcional).
- **RUT:** la regla de que el RUT se pide al solicitar aplica también a persona natural.
- **Dónde se elige el tipo:**
  - `/clients`: selector obligatorio al crear y editar. En los clientes existentes aparece vacío ("Sin definir — se trata como jurídica").
  - Registro del portal: selector obligatorio.
  - Asistente IA: campo opcional; si no llega, queda vacío.
  - Sincronización Siesa: no lo toca.
- **Valores por defecto en el seed:** para persona natural, `CAMARA_COMERCIO` y `CEDULA_REP_LEGAL` quedan en `NO_APLICA`; RUT y certificación bancaria igual que jurídica. En organizaciones existentes, un script idempotente agrega la definición del atributo y no asigna valores (todo sigue como hoy hasta que el administrador lo configure).
- **Momento de la evaluación:** los documentos se evalúan con el tipo de persona del cliente en el momento de solicitar o autorizar. Cambiar el tipo después no invalida solicitudes ya enviadas.
- **Vista:** la ficha del cliente y el detalle de la solicitud muestran el tipo de persona.

## Restricción: sin cambios en cascada

- Un cliente sin tipo o `JURIDICA` recibe exactamente los mismos documentos que hoy.
- Un documento sin `cuandoPersonaNatural` se comporta igual para ambos tipos.
- La lectura del catálogo sin tipo de persona (pantallas, endpoints de catálogo) devuelve lo mismo que hoy (jurídica).

## Alcance funcional

1. **Modelo:** enum `TipoPersona` (`NATURAL`, `JURIDICA`) y `Client.personType` nullable.
2. **Shared:** constantes, etiquetas, `personType` en los schemas de cliente y registro del portal, valor `NO_APLICA`, y la función `effectiveCuandoFor(code, attributes, personType)`.
3. **Catálogo:** atributo `cuandoPersonaNatural` en `DOCUMENTO_REQUERIDO` (seed + script para organizaciones existentes). `deriveDocumentCatalogs` y `WasteRequestCatalogsService` aceptan `personType` opcional.
4. **Solicitud:** `precheck` y `submit` (interno y portal) resuelven los obligatorios con el tipo del cliente. `precheck` devuelve `personType`.
5. **Cotización:** `QuoteAuthorizationDocumentsService` resuelve obligatorios y opcionales con el tipo del cliente.
6. **Web:** selector en `ClientForm` y registro del portal; columna/insignia en `/clients`; wizard, panel de documentos y edición de documentos usan el "cuándo" efectivo según el tipo.

## Fuera de alcance

- Traer el tipo de persona desde Siesa.
- Deducir el tipo a partir del tipo de documento.
- Otros cambios por tipo de persona (contrato, plantillas del TE, crédito).
