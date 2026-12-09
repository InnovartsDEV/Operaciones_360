# Revisión multiempresa (2026-12-08)

Qué falta para que Operations360 funcione con varias empresas sin que una vea, imprima o rompa lo de otra. Revisión de solo lectura después de C5: código de la API y la web, base de pruebas `estandar` y la API corriendo en local. No se cambió código.

Cada hallazgo dice qué pasa, dónde está y qué se propone. Al final, lo que se revisó y está bien, y un orden sugerido.

## Riesgo alto

### A1. El tiquete de báscula de cualquier empresa imprime el logo de BIOGER

- **Qué pasa:** el PDF del tiquete dibuja siempre `ticket-logo.png`, que es el logo de BIOGER S.A.S. E.S.P. En C1 se hizo por empresa el encabezado (razón social, NIT, planta), pero el logo quedó fijo. Una segunda empresa con Báscula entrega a sus clientes tiquetes con el logo de BIOGER.
- **Dónde:** `apps/api/src/modules/yms/disposal-trips/infrastructure/pdf/pdfkit-ticket.renderer.ts` (lee el archivo al arrancar y lo dibuja en `doc.image(this.logo, …)`); `yms/disposal-trips/infrastructure/assets/ticket-logo.png`.
- **Propuesta:** usar el logo de la empresa (`organization.logo`, que ya edita Marca de la organización) y, si no tiene, imprimir el tiquete sin logo. Para BIOGER, una migración carga su logo actual como logo de la empresa, así su tiquete sale igual.

### A2. La descarga pública de plantillas de formularios responde 500

- **Qué pasa:** `GET /api/public/form-templates/:id/download` es anónima (sin sesión) y no lleva `@CrossOrganization()`. Desde C3, en modo estricto, la consulta del parámetro no tiene empresa y falla. Probado en local: responde 500 "La consulta no está limitada a la empresa activa" y el log dice `[OrganizationScope] Parameter.findUnique sin organizationId y sin empresa activa`.
- **A quién afecta:** a quien abre el enlace de descarga de un documento para llenar. Ese enlace lo arma el catálogo de solicitudes (`waste-request-catalogs.service.ts`) y se muestra en el portal y en el asistente de solicitudes. Los casos 05 a 44 no lo cubren, por eso no salió antes.
- **Propuesta:** marcar el controlador con `@CrossOrganization()` y mantener la regla de hoy (solo parámetros cuyo tipo tiene un archivo `url`). Agregar la ruta a un caso de prueba.
- **Para saber:** la descarga es pública a propósito. Cualquiera que tenga el id puede bajar ese archivo, sea de la empresa que sea. Los ids son largos y no se pueden adivinar en la práctica, y solo sirve para archivos de plantilla.

## Riesgo medio

### M1. Los correos salen con la marca de la plataforma, no con la de la empresa

- **Qué pasa:**
  - Todos los correos usan el logo de Operations360, un solo remitente (`MAIL_FROM`) y un solo servidor SMTP.
  - Varios correos a clientes sí nombran la empresa: cotización lista y avisos de solicitud.
  - Otros no la nombran: verificación de correo, cambio de contraseña, invitación al portal del conductor y recordatorio de servicio de mañana. El cliente de la segunda empresa recibe correos de "Operations360" sin saber de quién vienen.
- **Dónde:** `platform/mail/infrastructure/adapters/nodemailer-mail.adapter.ts` (logo fijo `assets/logo.png`, `from` de `MAIL_FROM`) y `templates/email-layout.ts`.
- **Propuesta:**
  1. Que cada correo lleve el nombre y el logo de la empresa (`MailJobContext` ya viaja con el trabajo; le falta la empresa). El logo de Operations360 queda solo en correos de plataforma, como los de superadmin.
  2. Opcional por empresa, en Integraciones: nombre del remitente y dirección de respuesta (`reply-to`). Cambiar el servidor SMTP por empresa queda para después, si una empresa lo pide.

### M2. El manual dentro de la app habla de "Bioger 360" a todas las empresas

- **Qué pasa:** `apps/web/public/manual/index.html` se titula "Manual Bioger 360" y explica el flujo con "Bioger recoge", "clientes de Bioger" y "Siesa, el sistema contable de Bioger". La app enlaza a ese manual para todas las empresas (`lib/manual-links.ts`).
- **Propuesta:** escribir el manual con palabras genéricas ("la empresa") y mostrar las secciones de Residuos, Báscula y Siesa solo a quien tenga esos servicios. Mientras tanto, ocultar el enlace a las empresas que no son BIOGER.
- **Limpieza menor:** `apps/web/public/Logo-bioger.webp` no se usa en ningún lado.

### M3. Una empresa nueva arranca sin los catálogos que necesita

- **Qué pasa:** al crear una empresa solo se cargan unidades de medida y los servicios por defecto (`afterCreateOrganization` en `lib/Auth.ts`). Quedan vacíos:
  - tipos de documento (`TIPO_DOCUMENTO`), que usan el registro de clientes y la regla del RUT
  - tipos de vehículo
  - frecuencias de recolección
  - documentos requeridos y entregables

  El superadmin tiene que saber qué crear, y en qué orden, antes de que la empresa pueda registrar clientes o crear solicitudes.
- **Propuesta:**
  - Un alta de empresa con catálogos mínimos genéricos: CC, NIT, CE y pasaporte; tipos de vehículo básicos; frecuencias.
  - Una lista de chequeo en Configurar organización que diga qué falta para operar: catálogos, plantillas si tiene Cotización, Siesa si tiene Cartera, encabezado y logo del tiquete si tiene Báscula.

### M4. Una persona en varias empresas: reglas que no cuadran (decisión del dueño)

- **Qué pasa hoy:**
  - **Cliente por invitación:** si el correo ya existe, se enlaza la cuenta a la nueva empresa, así que una persona puede ser cliente de dos empresas.
  - **Cliente por autorregistro** (`/portal/registro/<slug>`): rechaza "Ya existe una cuenta con este correo", aunque la cuenta sea solo de cliente de otra empresa.
  - **Conductor:** no puede tener cuenta en dos empresas (`isExclusiveAccount`). Si Gan Dynamic y BIOGER comparten un conductor contratista, la segunda empresa no lo puede invitar con el mismo correo.
  - **Personal:** puede ser miembro de varias empresas y cambia de empresa en el selector (correcto).
- **Preguntas:**
  1. ¿Un cliente que ya tiene cuenta en otra empresa puede autorregistrarse? Si sí: iniciar sesión y enlazar la cuenta, en vez de rechazar.
  2. ¿Un conductor puede trabajar para dos empresas con la misma cuenta? Si sí, el portal del conductor necesita elegir la empresa, como el personal.

### M5. Textos de residuos que ve una empresa sin el servicio de Residuos

**Hecho en C6.8 (TRASPASO item 77).**

- **Qué pasa:** el menú ya cambia ("Residuos" → "Productos", "Celdas" → "Lugares"), y Tarifas y el formulario de pesaje también se adaptan. Siguen diciendo "residuo" para todas:
  - las tarifas por cliente: "Tarifas de residuo" (`ClientTariffsForm.tsx`)
  - el selector del portal del conductor (`WasteTypeCombobox.tsx`)
  - el detalle de servicio del portal del cliente
  - los mensajes del asistente IA (`assistant.tsx`)
- **Propuesta:** hacerlo dentro de C6 (web a `features/` y rutas nuevas). Es el mismo trabajo de tocar cada pantalla.

### M6. Zona horaria fija de Bogotá (decisión del dueño)

- **Qué pasa:** `America/Bogota` está escrita en 25 lugares: tareas programadas, fechas de servicios, franjas, tiquete, correos y 12 archivos de la web. No hay zona horaria por empresa.
- **Por qué no urge:** mientras todas las empresas estén en Colombia, no pasa nada.
- **Pregunta:** ¿se espera una empresa en otro país? Si no, se deja anotado y no se toca.

## Riesgo bajo y pendientes conocidos

| # | Qué | Dónde | Propuesta |
|---|---|---|---|
| B1 | `GET /api/schedule` (y `/route-schedule`) sin fecha responde 500, sin el formato de error normal | `tms/fixed-routes/application/route-schedule.service.ts` (`parseDateOnly`) | 400 "Indica la fecha" (visto en item 53, sigue igual) |
| B2 | La auditoría de servicios de la empresa a veces guarda la empresa como `undefined` | `core/audit/infrastructure/http/audit.interceptor.ts` | Reproducir y corregir (visto en item 53; hoy no se reprodujo) |
| B3 | Todos los archivos subidos van a una sola carpeta `uploads/`; el acceso sí pasa por controladores con filtro por empresa | `common/storage/file-storage.service.ts` | Subcarpeta por empresa para respaldos, cuotas y baja de una empresa; no urge |
| B4 | La lista de servicios prendidos de cada empresa se guarda 30 s en memoria por proceso | `lib/organization-modules.ts` | Con varias copias de la API, prender o apagar un servicio tarda hasta 30 s en las otras. Aceptable; anotar para cuando se escale |
| B5 | Prefijos de consecutivos iguales para todas (`SOL-`, `SRV-`, propuestas, tiquetes); la numeración sí es por empresa (dos empresas pueden tener `SOL-0001`) | `pom/waste-requests/application/folio.service.ts` y similares | Decisión: ¿cada empresa quiere su prefijo? |
| B6 | Ajustes del sistema (intentos de ingreso, bloqueo, sesión, contraseñas) iguales para todas | `core/system-settings` | Decisión: dejarlo de plataforma (recomendado) o por empresa |
| B7 | Borrar una empresa con datos falla (50 tablas lo impiden), así que no deja datos huérfanos; pero no hay proceso de baja ni de exportación | base de datos | Definirlo cuando haga falta |
| B8 | El enlace viejo `/portal/registro` sigue yendo a BIOGER (`CLIENT_PORTAL_ORG_SLUG`) | `pom/client-portal` | Quitarlo cuando no queden enlaces viejos en circulación |
| B9 | 31 excepciones de arquitectura (11 del asistente IA, que lee de todos los módulos) | `src/architecture.spec.ts` | Bajarlas con puertos, poco a poco |

## Revisado y bien

- **Tareas programadas** (sincronización de Siesa, caché de cartera, franjas vencidas, recordatorios del día siguiente): recorren empresa por empresa o filtran por la empresa de cada registro. Fuera de una petición el filtro automático no actúa, pero estas consultas ya llevan la empresa escrita.
- **Colas:** la de correos solo envía; no consulta tablas de empresa.
- **SQL crudo** (11 archivos): las listas filtran `organization_id`. Los bloqueos `FOR UPDATE` son por id, dentro de operaciones que ya validaron la empresa.
- **Consecutivos:** `sequence_counters` es por empresa y por tipo.
- **Únicos de la base:** en las tablas de empresa, cada índice único cuelga de un padre de la misma empresa. No hay únicos globales que choquen entre empresas, salvo los que son de plataforma a propósito: correo de usuario, y slug y NIT de la organización.
- **Búsquedas por folio, tiquete o placa:** siempre con empresa.
- **Cachés** (servicios prendidos, cartera en Redis, cartera local, programación): todas llevan la empresa en la clave.
- **Integraciones** (Siesa, motor de plantillas): por empresa y cifradas (C2).
- **Portales sin empresa en la URL** (cliente, conductor, registro): llevan `@CrossOrganization()` y se limitan por la cuenta. La única falla es A2.
- **Asistente IA:** responde por streaming y conserva la empresa de la petición; sus herramientas pasan por los mismos permisos.
- **Tipos de parámetro globales:** un admin de empresa no los puede cambiar ni borrar.
- **Navegador:** al cambiar de empresa y al cerrar sesión se borran la caché guardada y las acciones sin sincronizar del conductor.
- **Aislamiento:** `casos/41` (178 rutas con ids de otra empresa, 0 fugas) y `casos/44` (300 peticiones simultáneas de dos empresas sin cruces) siguen en verde después de C5.

## Orden sugerido

1. **R1, rápido:** A2 (un decorador y un caso de prueba) y A1 (logo del tiquete por empresa, con migración para BIOGER).
2. **R2, marca por empresa:** M1 (correos con nombre y logo de la empresa) y M2 (manual genérico u oculto).
3. **R3, alta de empresa:** M3 (catálogos mínimos y lista de chequeo). Conviene tenerlo antes de dar de alta a Gan Dynamic.
4. **Decisiones del dueño:** M4 (personas en varias empresas), M6 (zona horaria), B5 (prefijos) y B6 (ajustes de plataforma).
5. **Con C6:** M5 (textos de residuos en la web), junto con pasar la web a las rutas nuevas.
6. **Pendientes conocidos:** B1 y B2 pueden ir en R1.
