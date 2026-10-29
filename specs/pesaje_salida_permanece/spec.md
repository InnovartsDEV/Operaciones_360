# El viaje finalizado permanece en la tabla de pesaje

## Historia de usuario

Al registrar el pesaje de salida de un viaje, el registro desaparece de la tabla de `/scales?tab=weighing`. El operador pierde la referencia de lo que acaba de pesar y no puede verificar el resultado. El viaje debe quedar en estado **Finalizado** y seguir visible en la tabla.

## Contexto técnico (causa raíz)

- `registerExit` (`prisma-disposal-trip.repository.ts`) ya cambia correctamente el viaje a `FINALIZADO` y guarda `exitScaleId`, `exitWeight`, `exitAt`. El estado se persiste bien; el problema es de **listado**.
- `DisposalTripsService.list` (sin fecha en el filtro, vista por defecto "Hoy y viajes abiertos") llama a `findMany` con `serviceDate = bogotaToday()` e `includeOpen = true`.
- `findMany` filtra con `OR: [{ serviceDate: <hoy> }, { status IN (PENDIENTE_INGRESO, EN_PLANTA) }]`.
- Un viaje abierto con `serviceDate` anterior a hoy (ingresó ayer o programado para otra fecha y pesado hoy) se mostraba por ser "abierto". Al registrar la salida pasa a `FINALIZADO`: deja de ser abierto y su `serviceDate` ≠ hoy, por lo que ya no cumple ninguna rama del `OR` y desaparece.
- Con el filtro de estado en "En planta" o "Pendiente ingreso" el viaje finalizado deja de coincidir con el filtro por diseño; eso es esperado y no se cambia.
- En el web, `WeighingExitForm` invalida `weighingKeys.all()` y la lista se vuelve a consultar, así que la desaparición viene del servidor, no de la caché.

## Decisiones propuestas (a validar si no convienen)

| Tema | Decisión |
|---|---|
| Criterio de visibilidad | En la vista por defecto (sin fecha) se muestran: viajes con `serviceDate` de hoy, viajes abiertos y **viajes finalizados con `exitAt` dentro del día de hoy (zona America/Bogota)** |
| Fecha de referencia del finalizado | `exitAt` (el momento real de la salida), no `serviceDate` |
| Con fecha seleccionada | Sin cambios: solo viajes con `serviceDate` igual a esa fecha. Se acepta que un viaje finalizado hoy con `serviceDate` anterior aparezca en la fecha de hoy solo en la vista por defecto |
| Filtro de estado | Sin cambios: filtra por el estado elegido; "Finalizado" lista los finalizados según el criterio de fecha anterior |
| Orden | Sin cambios (`serviceDate desc`, `createdAt desc`) |
| Cambios de esquema | Ninguno. `exitAt` ya existe en `DisposalTrip`; no hay migración |
| Retención | Los finalizados salen de la vista por defecto al día siguiente (se consultan con el filtro de fecha o estado "Finalizado" + fecha) |
| Experiencia al finalizar | Tras guardar la salida el diálogo se cierra y la fila queda con la insignia "Finalizado", peso de salida y hora de salida |

## Alcance funcional

### 1. API — listado
- Extender el repositorio `findMany` para que, cuando `includeOpen` sea verdadero, incluya también los viajes `FINALIZADO` con `exitAt` entre el inicio y el fin del día actual en Bogotá.
- El servicio `list` calcula ese rango (inicio inclusivo, fin exclusivo del día Bogotá) y lo pasa al repositorio por el filtro.
- Con `date` explícita no se agrega esta rama.
- Pruebas unitarias del servicio y del repositorio cubriendo: finalizado hoy con `serviceDate` anterior (aparece), finalizado ayer con `serviceDate` anterior (no aparece), finalizado hoy con `serviceDate` hoy (aparece una sola vez), consulta con fecha explícita (sin rama extra), consulta por estado.

### 2. Web — comportamiento de la tabla
- No se requieren cambios de lógica si el API devuelve el viaje; se verifica que la fila finalizada muestre badge, peso y hora de salida y que no ofrezca acciones de ingreso/salida.
- Al abrir un viaje finalizado por búsqueda de placa se conserva el aviso informativo existente.
- El estado vacío no debe mostrarse mientras haya finalizados visibles.

## Fuera de alcance
- Rediseño de la tabla, filtros o diálogos de pesaje.
- Cambiar el flujo de estados (`PENDIENTE_INGRESO → EN_PLANTA → FINALIZADO`) o permitir reabrir un viaje finalizado.
- Paginación o límite de resultados del listado.
- Cambiar el comportamiento del filtro de fecha explícita.
- Persistir filtros en URL o storage.

## Criterios de aceptación
1. Al registrar la salida, el viaje cambia a "Finalizado" y sigue en la tabla sin recargar manualmente.
2. Aplica también a viajes cuyo `serviceDate` es anterior a hoy.
3. La fila finalizada muestra el peso de salida, la hora de salida y la insignia "Finalizado".
4. La fila finalizada no ofrece botones de ingreso ni de salida.
5. Un viaje finalizado ayer no aparece en la vista por defecto de hoy.
6. Con el filtro "Finalizado" se listan los finalizados del día (según el criterio) y con una fecha explícita los de ese `serviceDate`.
7. Con el filtro "En planta" el viaje recién finalizado deja de listarse (esperado).
8. Un viaje no se duplica en el listado cuando cumple varias condiciones del `OR`.
9. Las pruebas del API pasan; `pnpm check-types` y `pnpm lint` pasan.

## Archivos impactados (referencia para implementación)
- `apps/api/src/modules/route-scheduling/disposal-trips/domain/ports/disposal-trip.repository.port.ts` (filtro de listado)
- `apps/api/src/modules/route-scheduling/disposal-trips/infrastructure/persistence/prisma-disposal-trip.repository.ts` (`findMany`)
- `apps/api/src/modules/route-scheduling/disposal-trips/application/disposal-trips.service.ts` (`list`)
- Specs: `disposal-trips.service.spec.ts`, `prisma-disposal-trip.repository.spec.ts`
- `apps/web/src/components/WeighingTab.tsx` (solo verificación; sin cambios previstos)

## Pruebas esperadas
- `pnpm --filter api test -- disposal-trip`.
- `pnpm check-types` y `pnpm lint`.
- Verificación manual de UI por parte del usuario (no se automatiza navegador).
