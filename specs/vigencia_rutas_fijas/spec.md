# Aclarar y desbloquear la vigencia en rutas fijas

## Historia de usuario

En la creación y edición de rutas fijas (`FixedRouteForm`) los campos "Vigente desde" y "Vigente hasta" no se entienden: no queda claro para qué sirven ni qué pasa si se llenan o se dejan vacíos. Además, el selector de fecha de cada campo bloquea fechas según el valor del otro (no deja elegir un "hasta" anterior al "desde" ni un "desde" posterior al "hasta"), lo que confunde y estorba al editar una ruta existente.

## Contexto técnico (estado actual)

- `apps/web/src/features/scheduling/components/FixedRouteForm.tsx` (~L397-422): dos `Input type="date"` opcionales. `startDate` lleva `max={form.endDate}` y `endDate` lleva `min={form.startDate}`; eso es el bloqueo del picker. Texto de ayuda actual: "Fuera de este rango la ruta no genera servicios en la programación. Sin fechas, la ruta corre indefinidamente."
- `packages/shared/src/schemas/fixed-route.ts`: `assertValidRange` rechaza al guardar si `endDate < startDate` ("La fecha de fin no puede ser anterior a la de inicio.").
- `FixedRoute.startDate/endDate` (`@db.Date`, nullable) se usan realmente: `prisma-fixed-route.repository.ts` filtra rutas activas en una fecha (`startDate` nulo o <= fecha, `endDate` nulo o >= fecha) y `driver-portal/domain/driver-routes.ts` hace la misma comprobación para el portal del conductor. Sin vigencia la ruta aplica siempre mientras `isActive`.
- `FixedRouteCard.tsx` muestra la vigencia con `formatValidity` ("Desde X", "Hasta X", "X — Y"); sin fechas no muestra nada.
- `applyRecurrence` en el form copia solo `startDate` desde la referencia de recurrencia del cliente (`ClientRecurringReference`), no `endDate`.

## Decisiones confirmadas

| Tema | Decisión |
|---|---|
| Alcance | Se mantiene el concepto de vigencia (rango opcional) y su lógica de negocio; no se eliminan columnas ni filtros |
| Problema a resolver | Claridad del propósito + bloqueo de fechas en el selector |
| Bloqueo del picker | Se quita el `min`/`max` cruzado entre "desde" y "hasta" |
| Validación de rango | Se conserva `fin >= inicio` al guardar (schema compartido), mostrada como error en línea junto al campo |

## Decisiones adicionales (a validar si no convienen)

- **Etiquetas**: "Vigente desde" / "Vigente hasta" pasan a "Inicio de operación" / "Fin de operación", ambas con "(opcional)".
- **Ayuda por campo**: texto breve bajo cada input explicando qué ocurre al dejarlo vacío (desde vacío = ya está operando; hasta vacío = sin fecha de cierre).
- **Texto general**: reemplazar la nota actual por una explicación con un ejemplo concreto de la programación semanal.
- **Limpiar fecha**: cada input permite borrar el valor para volver a "sin límite".
- **Tarjeta**: cuando no hay fechas, `FixedRouteCard` muestra "Sin límite de fechas" en lugar de nada.
- **Recurrencia del cliente**: "Usar esta recurrencia" sigue aplicando solo `startDate`.

## Alcance funcional

### 1. Desbloquear selectores
- Los dos inputs de fecha dejan de restringirse mutuamente.
- Si el rango es inválido (`fin < inicio`), se muestra el mensaje de error junto a "fin" desde el cambio de valor, y el guardado queda impedido hasta corregirlo.

### 2. Aclarar el propósito
- Textos nuevos en etiquetas y ayudas, en español, sin jerga.
- La ayuda debe responder: qué hace el rango, qué pasa fuera de él, qué pasa si se deja vacío.

### 3. Vista de la ruta
- `FixedRouteCard` comunica explícitamente "Sin límite de fechas" cuando ambas fechas son nulas.

## Fuera de alcance
- Eliminar o renombrar columnas `start_date`/`end_date` ni cambios de migración.
- Cambiar cómo la programación o el portal del conductor interpretan la vigencia.
- Cambios al API o al schema compartido (ya valida el rango).
- Aplicar `endDate` desde la recurrencia del cliente.
- Cambiar reglas de vigencia para tarifas u otras entidades.

## Criterios de aceptación
1. Al elegir "inicio", el selector de "fin" no deshabilita fechas anteriores; y viceversa.
2. Si el usuario deja `fin < inicio`, ve el error en línea y no puede guardar; al corregir, desaparece.
3. Editar una ruta existente con fechas permite cambiar cualquiera de las dos libremente.
4. Las etiquetas y ayudas explican qué hace el rango y qué significa dejarlo vacío.
5. Una ruta sin fechas muestra "Sin límite de fechas" en su tarjeta; con fechas conserva el formato actual.
6. Guardar rutas con rango válido, solo inicio, solo fin o sin fechas funciona igual que antes.

## Archivos impactados (referencia para implementación)
- `apps/web/src/features/scheduling/components/FixedRouteForm.tsx` (inputs, etiquetas, ayudas, error en línea)
- `apps/web/src/features/scheduling/components/FixedRouteCard.tsx` (texto sin fechas)

## Pruebas esperadas
- `pnpm check-types` y `pnpm --filter web lint`.
- Verificación manual de UI por parte del usuario (no se automatiza navegador): crear y editar rutas con las cuatro combinaciones de fechas y con rango inválido.
