# Tiquete de pesaje en PDF (entrada y salida)

## Historia de usuario

Hoy, al registrar el pesaje lleno (entrada) o el pesaje vacío (salida) solo aparece un aviso en pantalla; el operador no se lleva ningún comprobante. Se necesita que el sistema genere un tiquete en PDF, en el formato del tiquete físico de Bioger (`image-20261006-190735.png` en la raíz del repo), con número consecutivo, datos del cliente/generador/vehículo, pesos y producto. El tiquete se abre automáticamente al registrar el pesaje y se puede reimprimir después desde el detalle del viaje.

## Contexto técnico (estado actual)

- `apps/api/src/modules/route-scheduling/disposal-trips/` (hexagonal: `application/`, `domain/`, `infrastructure/http|persistence`) implementa el pesaje. `WeighingController` (`@RequireActiveOrg()`, `@Controller('weighing')`) expone `GET trips`, `GET trips/:id/detail`, `POST scales/:id/read`, `POST trips/:id/entry` (permiso `weighing:registerEntry`), `POST trips/:id/exit` (permiso `weighing:registerExit`).
- `DisposalTrip` (Prisma) guarda `plate`, `driverId`, `serviceDate`, `tripNumber` (consecutivo **del viaje por vehículo y fecha**, no es el número de tiquete), `entryWeight/entryAt/entryScaleId`, `exitWeight/exitAt/exitScaleId`, `netWeight`, `observations`, `servedRequestsCount`. Sus `DisposalTripEntry` guardan `clientId`, `generatorName`, `generatorDocument`, `wasteTypeId`, `originId`, `treatmentId`, `disposalSiteId`, `manifestNumber`.
- `toDisposalTripView` (`disposal-trips.service.ts`) ya resuelve nombres de cliente y sitios de disposición para el DTO `DisposalTrip` de `@repo/shared`; los nombres de residuo y origen se resuelven por `Parameter`.
- El tipo de vehículo y su capacidad salen del parámetro de tipo de vehículo (`capacidad_maxima` + unidad), igual que en `waste-requests`.
- No hay librería de PDF instalada en el monorepo.
- Todas las respuestas de la API pasan por `ResponseInterceptor` (`ApiResponseDto`); los endpoints que devuelven un archivo o stream usan `@SkipApiResponse` (como el SSE de `ai`).
- Web: `WeighingEntryForm` y `WeighingExitForm` muestran un `toast.success` en `onSuccess`; el detalle del viaje vive en `WeighingTab.tsx` (`detailTrip`). `apiClient` (`lib/api-client.ts`) está pensado para JSON.
- Logo disponible en `apps/web/public/` (`Logo-bioger.webp`, `Logo.webp`).

## Decisiones confirmadas

| Tema | Decisión |
|---|---|
| Generación | PDF generado en el **backend** |
| Momento | Se genera un tiquete al registrar la **entrada** (parcial) y otro al registrar la **salida** (completo) |
| Numeración | "Tiquete No." es **un solo consecutivo por viaje**, secuencial por organización, asignado al registrar la entrada; el tiquete de salida lleva el mismo número |
| Entrega | Al registrar el pesaje el PDF se abre automáticamente en una pestaña lista para imprimir; además hay botón de reimpresión en el detalle del viaje |
| QR | **Sin QR** por ahora (ni su texto de autenticidad); queda para otro spec |
| Encabezado | Datos fijos de Bioger en configuración del backend (razón social, NIT, dirección, teléfono, logo); sin pantalla de administración |
| Papel | **No definido todavía**: el PDF se diseña para tira térmica de 80 mm de ancho con alto variable, con el ancho en una constante única para poder cambiarlo a 58 mm o A4 sin rediseñar |

## Decisiones adicionales (a validar si no convienen)

- **Alcance del número**: único por organización, nunca se reutiliza ni se reinicia; sin prefijo de año.
- **Viajes existentes sin número**: el campo es opcional en BD; si se pide el tiquete de un viaje que no lo tiene, se asigna el siguiente consecutivo en ese momento (y queda fijo).
- **Asignación atómica**: el contador por organización se incrementa dentro de la misma transacción que registra la entrada, para evitar números repetidos con dos básculas simultáneas.
- **Tiquete de entrada (parcial)**: muestra Fecha Peso 1 y Peso 1; Fecha Peso 2, Peso 2 y Peso neto aparecen como "—". El de salida muestra todo.
- **Campos del tiquete** (según la imagen): Tiquete No., Cliente, NIT, Generador, Placa, Fecha Peso 1 / 2, Peso 1 / 2 / Neto, Tipo de vehículo, Capacidad, Conductor, Producto (residuo), Origen, Destino (sitio de disposición), Nota (observaciones).
- **Varios servicios en un viaje**: Cliente, Generador, Producto, Origen y Destino se muestran como la lista de valores distintos separados por coma (mismo criterio que `clientNames` de los formularios); NIT sigue el orden de los clientes.
- **Valores vacíos**: texto "SIN NOMBRE" para conductor ausente (como en la imagen) y "—" para el resto.
- **Formato**: pesos con separador de miles y "kg" (`es-CO`), fechas `dd/mm/aaaa hh:mm:ss a. m./p. m.` en zona horaria de Colombia.
- **Permiso**: lectura del tiquete con `weighing:read`; no se crea permiso nuevo.
- **Sin auditoría**: la consulta/reimpresión no escribe en `AuditLog`; el consecutivo asignado queda cubierto por la auditoría que ya tiene el registro de entrada.
- **Ventanas emergentes bloqueadas**: si el navegador bloquea la apertura automática, el aviso de éxito incluye una acción "Abrir tiquete".
- **Sin conexión**: el registro de pesaje ya exige conexión; generar el tiquete también.

## Alcance funcional

### 1. Consecutivo de tiquete
- Nuevo campo `ticketNumber` (entero, opcional) en `DisposalTrip`, único por `organizationId` (`@@unique([organizationId, ticketNumber])`).
- Contador por organización (tabla propia con `organizationId` + último número) incrementado atómicamente al registrar la entrada.
- El DTO `DisposalTrip` de `@repo/shared` expone `ticketNumber` (puede ser `null` en viajes anteriores).

### 2. Generación del PDF (API)
- Endpoint `GET /api/weighing/trips/:id/ticket?stage=entry|exit` (`@MemberHasPermission({ weighing: ['read'] })`, `@SkipApiResponse`), que responde `application/pdf` con `Content-Disposition: inline; filename="tiquete-<n>.pdf"`.
- `stage=exit` solo es válido si el viaje está `FINALIZADO`; `stage=entry` solo si ya tiene entrada registrada (`EN_PLANTA` o `FINALIZADO`). En otro caso responde 409 con mensaje claro.
- Viaje inexistente o de otra organización responde 404.
- El documento sigue el diseño de la imagen de referencia: encabezado con logo y datos fijos de Bioger, bloque de datos clave-valor, sin QR.
- Un servicio de aplicación arma los datos (viaje, entries, cliente, vehículo, conductor, nombres de parámetros, sitio de disposición) y un puerto/adaptador de infraestructura renderiza el PDF; el dominio no depende de la librería de PDF.

### 3. Entrega en la web
- Tras el éxito de `registerEntry` y de `registerExit`, el sistema pide el tiquete correspondiente y lo abre en una pestaña nueva; el toast de éxito se conserva.
- Si la generación del PDF falla, el pesaje queda registrado igual: se muestra un aviso de error con la acción "Reintentar tiquete", sin revertir nada.
- En el menú de acciones de cada fila y en el detalle del viaje (`detailTrip`) aparecen las opciones "Regenerar tiquete de entrada" (si hay entrada) y "Regenerar tiquete de salida" (si está finalizado), visibles solo con `can('weighing', 'read')`.
- La descarga usa la sesión por cookie (`credentials: 'include'`) y un `Blob`; no pasa por el parseo JSON de `apiClient`.

### 4. Accesibilidad y responsive
- Los botones de reimpresión tienen texto visible y son operables con teclado.
- En móvil el PDF se abre en una pestaña nueva o se descarga según el navegador; no hay requisitos de maquetación adicionales para el PDF fuera de su ancho.

## Fuera de alcance
- QR y página pública de verificación.
- Envío del tiquete por correo.
- Pantalla de administración de los datos del encabezado.
- Impresión silenciosa/ESC-POS directa a la impresora térmica.
- Tiquetes para otros flujos (recolección del conductor, solicitudes).
- Cambios a las reglas de validación de peso o al flujo de entrada/salida.
- Anulación o corrección de tiquetes ya emitidos.

## Criterios de aceptación
1. Al registrar el pesaje lleno, se abre una pestaña con el PDF del tiquete de entrada con número, cliente, placa, Fecha Peso 1 y Peso 1; los campos de Peso 2 y neto salen como "—".
2. Al registrar el pesaje vacío, se abre el PDF del tiquete de salida con el **mismo número** de la entrada, ambos pesos y el peso neto.
3. Dos viajes distintos de la misma organización nunca comparten número; organizaciones distintas tienen contadores independientes.
4. El PDF contiene los campos de la imagen de referencia (excepto el QR) con los datos reales del viaje.
5. En un viaje con varios servicios, los campos multivalor muestran los valores distintos separados por coma.
6. Desde el detalle de un viaje con entrada o finalizado se puede reimprimir el tiquete y sale con el mismo número.
7. Pedir `stage=exit` de un viaje no finalizado, o `stage=entry` de uno sin entrada, devuelve 409; un viaje ajeno devuelve 404; sin permiso `weighing:read` devuelve 403.
8. Si falla la generación del PDF, el pesaje queda registrado y se ofrece reintentar.
9. Si el navegador bloquea la ventana emergente, el aviso ofrece "Abrir tiquete".
10. Un viaje previo sin `ticketNumber` recibe un número al pedir su tiquete y lo conserva en pedidos posteriores.

## Archivos impactados (referencia para implementación)
- `apps/api/prisma/schema.prisma` + migración (`ticketNumber`, contador por organización)
- `apps/api/src/modules/route-scheduling/disposal-trips/` (servicio de armado de datos, puerto y adaptador PDF, endpoint en `weighing.controller.ts`, asignación del número en el registro de entrada)
- `apps/api/package.json` (librería de PDF, p. ej. `pdfkit`)
- `packages/shared` (campo `ticketNumber` en el esquema `DisposalTrip`)
- `apps/web/src/components/forms/WeighingEntryForm.tsx`, `WeighingExitForm.tsx`, `apps/web/src/components/WeighingTab.tsx`, `apps/web/src/lib/weighing.ts` (descarga y apertura del PDF)

## Pruebas esperadas
- Pruebas unitarias del servicio (armado de datos, formato de pesos/fechas, multivalores, número fijo entre entrada y salida) y del adaptador PDF (devuelve un PDF válido no vacío).
- Pruebas del repositorio/servicio para asignación atómica del consecutivo.
- `pnpm check-types`, `pnpm --filter api test` y `pnpm --filter web lint`.
- Verificación manual del PDF por parte del usuario en pantalla y en la impresora real una vez definido el papel.
