# Validación del residuo contra el cliente y el servicio contratado

## Historia de usuario

Objetivo: impedir que se registren residuos que no correspondan al cliente o al servicio contratado, y evitar que la clasificación del residuo dependa solo de la elección manual del operario de báscula.

- Validar los tipos de residuo habilitados para cada cliente.
- Aplicar la restricción de residuos **ordinarios** a los clientes que no tienen habilitada la condición **domiciliario**.
- Diferenciar residuos con nombres similares pero clasificación distinta.
- Consultar la parametrización de tarifas y tratamientos antes de registrar el pesaje.
- En servicios sin solicitud previa, identificar el residuo en planta mediante un flujo controlado: queda fuera de alcance (el "Ingreso en planta" se descartó en `specs/consulta_placa_bascula/`); la báscula valida el residuo contra el cliente elegido.

> Alcance simplificado (revisión 2026-10-19): el catálogo se filtra por **tarifa vigente** del cliente reutilizando el puerto existente. Se descartan el catálogo "una opción por tarifa", `tariffId` en el pesaje, la tabla de residuos por parada de ruta fija y el validador con tres mensajes de la versión anterior.

## Contexto técnico (estado actual)

- **Tipo de residuo** = `Parameter` del tipo de sistema `TIPO_RESIDUO` (global, `organizationId: null`). Atributos definidos en `apps/api/prisma/seed.ts`: `codigo_respel` (STRING), `tipo_residuo` (STRING; con valor solo en 8 residuos de construcción y demolición: subclasificación RCD 1.1–1.4 y 2.2 con su descripción de materiales), `peligroso` (BOOLEAN). `isHazardousWasteType` en `packages/shared/src/entities/disposal-trip.ts`. El seed solo agrega atributos faltantes, no borra.
- **Parámetros** (`apps/web/src/routes/parameters.tsx`): tabla genérica; cada atributo del tipo es una columna (`sortedAttributes` + `formatAttributeValue`). Para tipos de residuo hoy muestra "Código RESPEL", "Tipo de residuo" (siempre vacío) y "Residuo peligroso (RESPEL)" como Sí/No.
- **Cliente**: `Client.domiciliary Boolean @default(false)` existe (checkbox "Domiciliario" en `ClientForm.tsx`) y hoy no se usa en ninguna regla.
- **Residuos habilitados por cliente**: `CLIENT_WASTE_TYPES_PORT` (`route-scheduling/domain/ports/client-waste-types.port.ts`) + `ClientWasteTypesAdapter` (`bioger-360/scheduling-integration/`): tipos de las `ClientTariff` vigentes en la fecha (`validFrom/validUntil`) cuya `Tariff` está `ACTIVA`, no eliminada, no vencida y con `wasteTypeId`. Devuelve `{ id, name }`. Lo usa solo el servicio puntual nativo (`ScheduledServicesService.validateWasteTypes`).
- **Tratamientos por residuo**: `TratamientoTipoResiduo` (tratamiento + residuo + celda). `WASTE_TREATMENT_CATALOG_PORT` devuelve tratamientos por residuo.
- **Conductor**: `driver-portal.service.ts` → `recordCollection` valida solo que el residuo exista en la organización (`assertValidWasteTypes`). `ScheduledServicesService.recordResult` (administración) igual.
- **Báscula**: `DisposalTripsService.registerEntry` exige cubrir los residuos declarados por el conductor; si el conductor no declaró, el operador elige **cualquier** residuo y **cualquier** tratamiento de la organización (`WeighingEntryForm.tsx` usa `GET /api/treatments`). Valida tratamiento ↔ residuo ↔ celda, no contra el cliente.

## Decisiones confirmadas

| Tema | Decisión |
|---|---|
| Atributo ordinario | Nuevo atributo BOOLEAN `ordinario` en `TIPO_RESIDUO`; se elimina el atributo `tipo_residuo` y su texto pasa a la descripción del tipo de residuo |
| Uso de ordinario | Clasifica (badge) **y** bloquea: un cliente con `domiciliary = false` nunca ve ni puede registrar un residuo ordinario, aunque tenga tarifa |
| Catálogo | Residuos de las tarifas vigentes del cliente (puerto existente), menos los ordinarios si el cliente no es domiciliario |
| Tarifa sin tipo de residuo | Una tarifa vigente del cliente sin `wasteTypeId` ("aplica a todos" en el formulario de tarifas) habilita **todos** los residuos activos de la organización (siempre menos los ordinarios si el cliente no es domiciliario) |
| Peligroso / RESPEL | La regla de negocio no cambia: un residuo es peligroso si `peligroso = true` **o** tiene `codigo_respel`. Una migración marca `peligroso = true` en los residuos con código RESPEL para que el formulario coincida con la tabla y la báscula |
| Tabla de tipos de residuo | Se quita "Tipo de residuo"; "Peligroso" y "Ordinario" se muestran juntos en una columna **Clasificación** con badges |

## Decisiones adicionales (a validar si no convienen)

### Atributo `ordinario`
- Migración de datos: en el tipo de sistema `TIPO_RESIDUO` borra la definición `tipo_residuo`, crea `ordinario` (BOOLEAN, opcional, etiqueta "Residuo ordinario") y quita la clave `tipo_residuo` del JSON `attributes` de los parámetros de ese tipo. Antes de borrar, la migración copia el texto de `tipo_residuo` a `Parameter.description` (si ya había descripción, lo agrega en una línea nueva), así no se pierde información.
- Orden de atributos: `codigo_respel` (0), `peligroso` (1), `ordinario` (2).
- `seed.ts` y `seed-data/tipo-residuo.ts` se actualizan (sin `tipo_residuo`; su texto como `description` de los 8 residuos RCD; `ordinario: false` por defecto). Los valores reales se marcan en Parámetros.
- `@repo/shared`: `ORDINARY_PARAMETER_ATTRIBUTE = 'ordinario'` + `isOrdinaryWasteType(attributes)`.
- Migración `peligroso`: para los residuos de sistema con `codigo_respel` no vacío se guarda `peligroso = true`; el seed de residuos también lo siembra así. El badge RESPEL y el formulario quedan alineados.
- Un residuo puede ser `ordinario` y `peligroso` a la vez solo si el usuario lo marca así; no se valida exclusividad.

### Tabla de tipos de residuo (Parámetros)
- Solo para el tipo `TIPO_RESIDUO`, las columnas quedan: **Código**, **Nombre**, **Código RESPEL** (o "—"), **Clasificación** (badges "RESPEL" y/o "Ordinario"; "—" si ninguno), **Estado**, **Acciones**.
- Los demás tipos de parámetro conservan la tabla genérica.
- El formulario de crear/editar no cambia (formulario dinámico de atributos: aparece el checkbox "Residuo ordinario").

### Catálogo de residuos habilitados
- Se amplía `CLIENT_WASTE_TYPES_PORT` (no se reemplaza): devuelve `{ id, code, name, hazardous, ordinary }` por residuo, sin duplicados (un residuo con varias tarifas vigentes aparece una vez).
- **Filtro ordinario**: si `Client.domiciliary = false`, se excluyen los residuos con `ordinario = true`.
- **Tarifa general** (sin `wasteTypeId`): si el cliente tiene al menos una tarifa vigente así, el catálogo trae todos los residuos activos de la organización (tipo `TIPO_RESIDUO`), sin duplicados, con el mismo filtro ordinario.
- **Cliente inexistente o sin tarifas vigentes**: lista vacía. Los consumidores muestran "El cliente no tiene residuos habilitados (tarifas vigentes). Configura sus tarifas." y bloquean.
- **Servicio de solicitud de residuos**: mismo filtro por tarifa en la fecha del servicio (la solicitud se cotizó con esas tarifas).
- Mensajes del API (constantes en `@repo/shared`, visibles en la UI por `SAFE_MESSAGE_PATTERNS`):
  - no habilitado: "El residuo {nombre} no está habilitado para el cliente {cliente} (sin tarifa vigente)."
  - ordinario: "El cliente {cliente} no es domiciliario: no puede entregar residuos ordinarios ({nombre})."
- Los selectores muestran código, nombre y badges (RESPEL/Ordinario) para diferenciar residuos de nombre parecido.

### Puntos de validación
- **Servicio puntual nativo** (crear/editar): flujo actual, ahora con el filtro ordinario y los badges.
- **Registro del conductor** (portal y "Registrar resultado" de administración): cada descarga debe estar en el catálogo del cliente del servicio en la fecha del servicio. Si el servicio no tiene cliente, no se valida contra cliente (la báscula lo valida al elegir cliente). El selector del conductor muestra solo residuos habilitados.
- **Báscula (pesaje lleno)**: cada entrada debe usar un residuo del catálogo del cliente de la entrada (cliente del servicio o el elegido por el operador). El tratamiento se elige entre los vinculados a ese residuo (`TratamientoTipoResiduo`), no entre todos los de la organización. Se conserva la validación tratamiento ↔ residuo ↔ celda.
- **Residuo declarado por el conductor que ya no es válido** (p. ej. tarifa vencida entre recolección y pesaje): la báscula bloquea esa entrada con el mensaje de no habilitado; la corrección se hace con "Editar resultado" en la programación.
- **Ruta fija**: las paradas no llevan residuos; el control ocurre en el registro del conductor y en la báscula.

### Fechas de consulta
- `serviceDate` de los endpoints de consulta de residuos habilitados y `date` de disponibilidad de vehículo usan `calendarDateSchema`: una fecha que no existe (`2026-13-45`, `2026-02-30`) responde 400 "La fecha no es válida.", nunca 500.

### Endpoints de consulta
- `GET /api/scheduled-services/client-waste-types?clientId&serviceDate` (existente, ahora con `code`, `hazardous`, `ordinary` y filtro ordinario).
- `GET /api/driver-portal/services/:id/waste-types` (conductor dueño del servicio): catálogo del cliente del servicio.
- Báscula: el detalle de viaje trae por servicio sus residuos habilitados; `GET /api/weighing/client-waste-types?clientId&serviceDate` para cliente elegido en planta.

## Alcance funcional

### 1. Datos
- Migración: atributo `ordinario` / borrado de `tipo_residuo` (definición y JSON, con verificación previa).
- Seed actualizado.

### 2. Contrato compartido
- `isOrdinaryWasteType`, tipo de residuo habilitado con `code`/`hazardous`/`ordinary`, mensajes de validación.

### 3. API
- Adaptador ampliado (código, clasificación, filtro ordinario).
- Validación en servicio puntual, `recordCollection`, `recordResult` y `registerEntry` de báscula.
- Endpoints de consulta.

### 4. UI
- Columna **Clasificación** en la tabla de tipos de residuo.
- Selector de residuo con código, nombre y badges en: `ScheduledServiceForm`/`ScheduledServiceEditForm`, `ScheduledServiceResultForm`, `CollectionRecordDialog`, `WeighingEntryForm` (este además filtra tratamientos por residuo).

## Fuera de alcance
- Aplicar la regla de ordinarios en la creación de solicitudes de residuos (wizard/portal público).
- Residuos por parada de ruta fija.
- Guardar la tarifa en la entrada de pesaje; opciones distintas por tarifa del mismo residuo.
- Excepciones o autorizaciones para cliente no domiciliario.
- Recalcular servicios ya materializados o resultados ya registrados.
- Clasificación automática por peso o fotos.

## Criterios de aceptación
1. En Parámetros, la tabla de tipos de residuo muestra Código, Nombre, Código RESPEL, Clasificación (badges RESPEL/Ordinario) y Estado; ya no aparece "Tipo de residuo".
2. El formulario de tipo de residuo tiene el checkbox "Residuo ordinario".
3. Un cliente no domiciliario no ve residuos ordinarios en ningún selector, aunque tenga tarifa, y el API rechaza con el mensaje de ordinario en puntual, registro del conductor y báscula.
4. Un cliente domiciliario sí puede usar residuos ordinarios de sus tarifas.
5. Los selectores muestran solo residuos de tarifas vigentes del cliente; un residuo fuera de ellas se rechaza en el API con el mensaje de no habilitado.
6. Dos residuos de nombre parecido se distinguen en los selectores por código y clasificación.
7. En báscula, el operador solo puede elegir residuos habilitados del cliente y tratamientos vinculados a ese residuo.
8. Un cliente sin tarifas vigentes muestra el aviso y bloquea el registro.
9. Los residuos que tenían valor en `tipo_residuo` (RCD 1.1–1.4 y 2.2) lo conservan en su descripción.
10. Un cliente con una tarifa vigente sin tipo de residuo ve todos los residuos activos (menos ordinarios si no es domiciliario).
11. Todo residuo con código RESPEL aparece con "Residuo peligroso" marcado en el formulario y con el badge RESPEL en la tabla.
12. `serviceDate=2026-13-45` o `2026-02-30` en los endpoints de consulta responde 400, no 500.

## Archivos impactados (referencia)
- `apps/api/prisma/` (migración, `seed.ts`, `seed-data/tipo-residuo.ts`)
- `packages/shared/src/entities/disposal-trip.ts`, mensajes y esquemas de pesaje/programación
- `apps/api/src/modules/route-scheduling/domain/ports/client-waste-types.port.ts`
- `apps/api/src/modules/bioger-360/scheduling-integration/adapters/client-waste-types.adapter.ts`
- `apps/api/src/modules/route-scheduling/` (`scheduled-services`, `driver-portal`, `disposal-trips`)
- `apps/web/src/routes/parameters.tsx`, `apps/web/src/features/scheduling/components/` (`ScheduledServiceForm`, `ScheduledServiceEditForm`, `ScheduledServiceResultForm`), `apps/web/src/components/driver-portal/CollectionRecordDialog.tsx`, `apps/web/src/components/forms/WeighingEntryForm.tsx`

## Pruebas
- Verificación final: `pnpm check-types`, lint web/api, `pnpm --filter api test` (suite existente, sin pruebas unitarias nuevas).
- Revisión manual del usuario.
