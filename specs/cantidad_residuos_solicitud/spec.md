# Campo de cantidad ampliado en la solicitud de recolección

## Historia de usuario

(Parte 2, resumen de cantidad/viajes según transporte: ver sección "Resumen según transporte" más abajo.)

En el paso "Residuos a recolectar" de la solicitud de recolección, el campo de cantidad es tan angosto que el número que se digita no se ve completo (por ejemplo `1250.50` queda cortado). El usuario no puede verificar lo que escribió. Se necesita ampliar el campo y el espacio que ocupa para que la cantidad se lea completa.

## Contexto técnico (estado actual)

- `apps/web/src/components/waste-request-wizard/steps/WasteDetailStep.tsx` renderiza la tabla de residuos. Cada fila tiene la celda Cantidad con un `flex gap-1.5` que contiene el `Input` de cantidad y el `Select` de unidad de medida.
- El `Input` (`id="wrw-quantity-{index}"`, `type="number"`, `step="0.01"`) usa `className="w-16"` (64px). Es la causa de que el número se corte.
- El `Select` de unidad usa `w-20 shrink-0` (80px) y la columna usa `TableHead className="min-w-40"` (160px): no hay espacio para agrandar el input sin subir el mínimo de la columna.
- La tabla está envuelta en `div.overflow-x-auto.rounded-lg.border`, por lo que una columna más ancha puede generar scroll horizontal si el contenedor es angosto.
- `WasteDetailStep` se reutiliza en `WasteRequestWizard.tsx` (crear solicitud, `routes/waste-requests_.new.tsx`) y en `components/forms/WasteRequestEditForm.tsx` (editar, `routes/waste-requests_.$id.edit.tsx`). Ambas rutas limitan el contenido a `max-w-3xl` (768px).
- La cantidad total (`totalQuantity`) del resumen se muestra aparte y no se modifica.

## Decisiones confirmadas

| Tema | Decisión |
|---|---|
| Qué se amplía | El campo de cantidad y la columna Cantidad de la tabla de residuos |
| Alcance | `WasteDetailStep`, por lo que aplica a crear y editar solicitud |
| Ancho de la página | El contenedor de crear y editar solicitud pasa de `max-w-3xl` (768px) a `max-w-6xl` (1152px) |

## Decisiones adicionales (a validar si no convienen)

- **Ancho del input**: pasa de `w-16` a un ancho que muestre completo un número de hasta 7 caracteres con 2 decimales (p. ej. `12345.67`), del orden de `w-28`. Se ajusta tras la revisión visual.
- **Columna Cantidad**: el `min-w` sube en proporción (input ampliado + select de unidad + gap).
- **Select de unidad**: sin cambios de ancho (`w-20`).
- **Ancho del formulario**: `max-w-3xl` → `max-w-6xl` en `routes/waste-requests_.new.tsx` y `routes/waste-requests_.$id.edit.tsx`, además de ensanchar la columna Cantidad. Como el contenedor es el de toda la página, los demás pasos del wizard (solicitante, clasificación, transporte, etc.) también se ven más anchos; no se rediseñan, solo ocupan el nuevo ancho.
- **Móvil**: se conserva el `overflow-x-auto` actual de la tabla; el scroll horizontal dentro del contenedor de la tabla es aceptable, no en la página.
- **Spinners del `type="number"`**: sin cambios.

## Alcance funcional

### 1. Campo de cantidad
- El número digitado se ve completo, sin recortes, para valores de hasta 7 caracteres con 2 decimales.
- El campo sigue alineado con el select de unidad en la misma fila y con la altura de los demás controles.

### 2. Columna Cantidad
- El mínimo de la columna acomoda input + select de unidad sin que se corten ni se apilen.
- Las demás columnas (Tipo de residuo, Tratamiento, Tarifa, Acciones) siguen legibles; no se corta su contenido ni se rompe la tabla.

## Resumen según transporte

### Contexto técnico
- En `WasteDetailStep.tsx` (líneas ~390-445) el bloque de resumen se renderiza con `showPricing`: Cantidad total, Suma de tarifas, input Viajes (`wrw-trips`, con botón "Usar automático") y la línea "N viajes × tarifa = total".
- Hoy el input Viajes está siempre visible. `autoTrips` solo se calcula si `form.requiresTransport` y hay capacidad de vehículo; con el checkbox apagado el usuario debe digitar los viajes a mano.
- El formulario público (`routes/solicitud.$orgSlug.tsx`) pasa `showPricing={false}`, por lo que no muestra este bloque y no cambia.
- El checkbox "Requiere que RCH transporte" (`wrw-requires-transport`, `form.requiresTransport`) está en la sección "Transporte y recolección" del mismo paso.

### Decisiones confirmadas
| Tema | Decisión |
|---|---|
| Checkbox apagado | El resumen muestra solo Cantidad total y Suma de tarifas |
| Checkbox activo | El resumen muestra además el input Viajes, "Usar automático" y la línea "N viajes × tarifa = total" (como hoy) |
| Ocultar vs deshabilitar | Se oculta el input Viajes y la línea de cálculo; no se deshabilitan |
| Al apagar el checkbox | Se limpia `manualTrips` (queda `null`) |
| Alcance | Formulario interno de crear y editar solicitud (mismo `WasteDetailStep`) |
| Formulario público | Sin cambios (`showPricing={false}`) |

### Alcance funcional
- Mientras `requiresTransport` sea falso: solo se ven Cantidad total y Suma de tarifas; no se ve el input Viajes, "Usar automático" ni la línea de cálculo; el texto de ayuda que invita a ingresar viajes manualmente tampoco se muestra.
- Mientras `requiresTransport` sea verdadero: el bloque se ve completo, igual que hoy.
- Al desmarcar el checkbox, `manualTrips` pasa a `null` para que no se guarde un valor oculto. Al volver a marcarlo, los viajes vuelven a calcularse automáticamente.
- En editar solicitud, si la solicitud llega con `requiresTransport` falso y `manualTrips` con valor, se trata igual: el campo no se muestra y no se envía un valor oculto.

## Fuera de alcance
- Cambios al API, a esquemas Zod de `@repo/shared` o a la validación de cantidad.
- Cambios a la lógica de cálculo de viajes, tarifa o cantidad total.
- Rediseño de la tabla, de las demás columnas o del wizard.
- Rediseñar los demás pasos del wizard para aprovechar el ancho nuevo (columnas, rejillas).
- Cambiar el ancho de otras páginas del repo.
- Cambios al formulario público de solicitud (`solicitud.$orgSlug.tsx`).
- Cambios al API o a la lógica de cálculo de viajes/tarifa en el backend.
- Otras vistas que muestran la cantidad en solo lectura (`waste-requests.tsx`, portal).

## Criterios de aceptación
1. Al digitar `12345.67` en la cantidad de un residuo, el número se ve completo.
2. El input de cantidad y el select de unidad quedan en la misma fila, alineados y sin cortarse.
3. En crear y en editar solicitud el cambio se ve igual.
4. En escritorio no aparece scroll horizontal en la página ni en la tabla; las demás columnas siguen legibles.
5. En móvil no hay scroll horizontal en la página (solo dentro del contenedor de la tabla si hace falta).
6. Con varias filas de residuos, todas muestran el campo ampliado.
7. Validación, cantidad total, viajes y tarifa funcionan igual que antes.
8. Crear y editar solicitud ocupan hasta `max-w-6xl` centrado; los demás pasos del wizard se muestran correctamente con el ancho nuevo, sin elementos estirados de forma rota.

9. Con "Requiere que RCH transporte" apagado, el resumen muestra solo Cantidad total y Suma de tarifas.
10. Con el checkbox activo, el resumen muestra además Viajes, "Usar automático" y la línea "N viajes × tarifa = total".
11. Al desmarcar el checkbox tras haber digitado viajes, el valor se limpia; al volver a marcarlo los viajes se calculan automáticamente.
12. Crear y editar solicitud se comportan igual; el formulario público no cambia.

## Archivos impactados (referencia para implementación)
- `apps/web/src/components/waste-request-wizard/steps/WasteDetailStep.tsx`
- `apps/web/src/routes/waste-requests_.new.tsx` (contenedor `max-w-3xl` → `max-w-6xl`)
- `apps/web/src/routes/waste-requests_.$id.edit.tsx` (contenedor `max-w-3xl` → `max-w-6xl`)

## Pruebas esperadas
- `pnpm check-types` y `pnpm --filter web lint`.
- Verificación manual de UI por parte del usuario (no se automatiza navegador): crear y editar solicitud, escritorio y móvil, con una y varias filas.
