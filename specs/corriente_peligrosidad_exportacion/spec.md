# Corriente de peligrosidad y dirección en la exportación de pesaje

## Historia de usuario

El Excel de pesaje (`pesaje_<desde>_<hasta>.xlsx`) se usa en el proceso de conciliación y liquidación. Hoy su columna `corriente` trae el **origen del residuo** (Industrial, Hospitalario, …), no la corriente de peligrosidad. Se necesita una columna independiente para la **corriente de peligrosidad** de los residuos peligrosos, y separar la **dirección de recolección** como dato propio, sin mezclar conceptos en una sola columna.

## Contexto técnico (estado actual)

- La exportación vive en `apps/api/src/modules/route-scheduling/disposal-trips/` (`DisposalTripExportService.buildRows`, `DisposalTripExportRow`, `ExceljsDisposalTripExportRenderer`). Spec base: [`exportar_pesaje_xlsx`](../exportar_pesaje_xlsx/spec.md).
- Columna actual `corriente` = `parameterNames[item.originId]` (parámetro `ORIGEN_RESIDUO`: Industrial, Hospitalario y similar, Comercial, …).
- El `Parameter` de tipo `TIPO_RESIDUO` ya tiene los atributos `codigo_respel` (código Y/A del Decreto 4741 / Basilea, p. ej. `Y8.7`, `A4060.6`, `A1180`), `peligroso` (booleano) y `ordinario`. Un residuo con `codigo_respel` quedó marcado `peligroso` (migración `20261019150000_waste_type_hazardous_from_respel_code`). **La corriente de peligrosidad ya existe como dato: es `codigo_respel`.** No hace falta columna nueva en base de datos.
- `DisposalTripEntry` guarda `scheduledServiceId`, `wasteTypeId`, `originId`, `generatorName`, `generatorDocument`, `manifestNumber`. No guarda dirección ni barrio.
- La dirección de un servicio ya se resuelve en lote con `ServiceAddressResolver` (`fixed-routes/application/service-address.resolver.ts`): dirección de la solicitud (`WasteRequest.pickupAddress`) → dirección de la parada de ruta fija → dirección del cliente → dirección de la última solicitud → `null`. Spec: [`direccion_parada_ruta_fija`](../direccion_parada_ruta_fija/spec.md).
- No existe en el modelo un campo "barrio", ni "ruta", ni "código del generador" que hoy se vuelquen en `corriente`; esa columna solo lleva el origen.

## Decisiones confirmadas

| Tema | Decisión |
|---|---|
| Corriente de peligrosidad | Columna independiente |
| Barrio | **Fuera de alcance.** Solo se separa la dirección de recolección |
| Dirección | Se obtiene del servicio o de la ruta cuando esté disponible |
| Tipo de residuo | Sigue siendo columna independiente (`residuo`) |
| Mezcla de conceptos | La corriente de peligrosidad no se reemplaza por barrio/dirección ni se combinan en un solo campo |

## Decisiones adicionales (a validar si no convienen)

- **Fuente de la corriente de peligrosidad**: `codigo_respel` del tipo de residuo de la entry, tal cual (`Y8.7`, `A1180`), solo cuando el residuo es peligroso. Residuo no peligroso o sin código → celda vacía. No se inventa un valor por defecto.
- **Columna `corriente` actual**: se **reemplaza** por `corriente_peligrosidad` y el origen del residuo pasa a su propia columna `origen`, para que el nombre `corriente` no siga ambiguo. Alternativa: dejar `corriente` como está (origen) y solo añadir las dos nuevas; elegir según lo que exija el formato de conciliación.
- **Dirección**: nueva columna `direccion` con la dirección de recolección resuelta por `ServiceAddressResolver` para el `scheduledServiceId` de la entry. Sin dirección → celda vacía.
- **Orden de columnas**: `… cliente, generador, direccion, residuo, corriente_peligrosidad, origen, Manifiesto, tratamiento …` (el resto igual). El export pasa de 19 a 21 columnas.
- **Nombres de encabezado**: `corriente_peligrosidad`, `origen`, `direccion` (minúscula, sin tilde, como el resto del formato).
- **Resolución en lote**: parámetros y direcciones se piden una sola vez por exportación (sin N+1).
- **Sin migración ni cambio de datos**: los viajes ya finalizados se exportan con el nuevo formato porque todo se deriva al generar el archivo.
- **Otras superficies** (tabla de pesaje, tiquete PDF): no cambian.

## Alcance funcional

### 1. Contrato de la fila (API)
- `DisposalTripExportRow` gana `direccion`, `corriente_peligrosidad` y `origen`; se retira el uso actual de `corriente`.

### 2. Armado de filas
- `DisposalTripExportService.buildRows` resuelve `codigo_respel` y `peligroso` del tipo de residuo de cada entry (en lote) y arma `corriente_peligrosidad`.
- Resuelve la dirección de cada entry con `ServiceAddressResolver`, en lote por `scheduledServiceId`; el módulo de pesaje la consume sin importar código de `bioger-360`.
- `origen` toma el nombre del parámetro `originId`.

### 3. Render del Excel
- `EXPORT_COLUMNS` del renderer incluye las tres columnas en el orden indicado, con anchos razonables (`direccion` ancho, `corriente_peligrosidad` corto).

### 4. Validación con conciliación y liquidación
- Antes de cerrar, el usuario valida el archivo generado contra el formato real de conciliación y liquidación (nombres, orden y si `corriente` debe conservarse).

## Fuera de alcance
- Columna o dato de barrio, ruta o código del generador.
- Agregar atributos nuevos a los parámetros o capturar la corriente de peligrosidad por entry.
- Cambios al formulario de pesaje, a la tabla del tab de pesaje o al tiquete PDF.
- Geocodificar o validar direcciones.
- Reescribir datos históricos.

## Criterios de aceptación
1. El Excel incluye la columna `corriente_peligrosidad`, separada de `residuo` y de `origen`.
2. Para un residuo peligroso con `codigo_respel`, `corriente_peligrosidad` muestra ese código; para uno no peligroso o sin código, la celda queda vacía.
3. `origen` muestra el origen del residuo (lo que antes salía en `corriente`).
4. `direccion` muestra la dirección de recolección del servicio (solicitud → parada → cliente → última solicitud); vacía si no hay ninguna.
5. No hay columna de barrio y ningún campo mezcla corriente, dirección u origen.
6. Una exportación no genera una consulta por fila para resolver parámetros ni direcciones.
7. El resto de columnas conserva nombre, orden relativo y formato.
8. El usuario confirma que el archivo cumple el formato de conciliación y liquidación.

## Archivos impactados (referencia)
- `apps/api/src/modules/route-scheduling/disposal-trips/domain/entities/disposal-trip-export-row.ts`
- `apps/api/src/modules/route-scheduling/disposal-trips/application/disposal-trip-export.service.ts`
- `apps/api/src/modules/route-scheduling/disposal-trips/domain/ports/disposal-trip.repository.port.ts` y `infrastructure/persistence/prisma-disposal-trip.repository.ts` (atributos del tipo de residuo en lote, servicios por id)
- `apps/api/src/modules/route-scheduling/disposal-trips/infrastructure/export/exceljs-disposal-trip-export.renderer.ts`
- `apps/api/src/modules/route-scheduling/disposal-trips/disposal-trips.module.ts` y módulo de `fixed-routes` (exponer `ServiceAddressResolver`)
- Specs existentes: `disposal-trip-export.service.spec.ts`, `exceljs-disposal-trip-export.renderer.spec.ts` (ajustar a las columnas nuevas)

## Verificación esperada
- `pnpm check-types`, `pnpm --filter api lint`, `pnpm --filter api test` (ajustando los specs existentes del export; sin specs nuevos).
- Revisión manual del usuario abriendo el Excel y contrastándolo con el formato de conciliación y liquidación.
