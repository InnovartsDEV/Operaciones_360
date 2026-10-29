# Modales de pesaje: báscula y peso primero, header y footer fijos

## Historia de usuario

En los modales "Registrar pesaje lleno" (entrada) y "Registrar pesaje vacío" (salida) el operador tiene que bajar por un resumen largo del viaje, el vehículo y cada servicio antes de llegar a lo que realmente hace en la báscula: elegir la báscula, leer o digitar el peso y confirmar. Además, al hacer scroll el título y los botones "Cancelar / Registrar" se pierden de vista. Se necesita que lo primero que vea el usuario sea el bloque de báscula y peso (con el botón de leer báscula) y que el header y el footer del modal queden fijos mientras el cuerpo hace scroll.

## Contexto técnico (estado actual)

- `apps/web/src/components/WeighingTab.tsx` monta los formularios dentro de `ResponsiveDialog` / `ResponsiveDialogContent` con `className="max-h-[85vh] overflow-y-auto"`: entrada con `size="detail"`, salida con `size="form"`. Todo el contenido, incluidos header y footer, hace scroll junto.
- `ResponsiveDialogContent` (`components/responsive-dialog.tsx`) renderiza `DialogContent` en escritorio y `SheetContent side="bottom"` (`gap-4 p-4 pt-3`) en móvil.
- `DialogContent` (`components/ui/dialog.tsx`) es un `grid` con `gap-4 p-4 overflow-y-auto` y `max-h-[calc(100svh-2rem)]`. `DialogFooter` usa márgenes negativos (`-mx-4 -mb-4`) con borde superior y fondo `muted/50` para llegar a los bordes del modal.
- `components/forms/WeighingEntryForm.tsx` renderiza, en orden: `DialogHeader`, y dentro de `<form>`: resumen (Registro / Solicitudes atendidas / Clientes), alertas (sin servicios, sin orígenes), `VehicleSummary`, un `fieldset` por servicio, el `fieldset` "Báscula y peso" (`ScaleSelectField` "Báscula de entrada" + `WeightField` "Peso lleno" con botón de leer báscula), Observaciones y `DialogFooter`.
- `components/forms/WeighingExitForm.tsx` renderiza: `DialogHeader`, y dentro de `<form>`: resumen (8 datos), `ScaleSelectField` "Báscula de salida", `WeightField` "Peso vacío" (con leer báscula), "Fecha y hora de salida", franja Peso lleno / Peso vacío / Peso neto, Observaciones y `DialogFooter`.
- El botón de envío vive dentro de `<form>` dentro del `DialogFooter`; si el footer pasa a ser un elemento fuera del `<form>`, el botón necesita asociarse al formulario (atributo `form`).
- `components/forms/weighing-fields.tsx` exporta `ScaleSelectField` y `WeightField` (no se modifican).
- Convención del repo: el formulario renderiza su propio `DialogHeader`/`DialogTitle` y footer; la ruta/pestaña es dueña del `Dialog`.

## Decisiones confirmadas

| Tema | Decisión |
|---|---|
| Alcance | Ambos modales: entrada (`WeighingEntryForm`) y salida (`WeighingExitForm`) |
| Qué sube | Entrada: `fieldset` "Báscula y peso" (Báscula de entrada + Peso lleno + botón leer báscula). Salida: Báscula de salida + Peso vacío + botón leer báscula |
| Posición | Primer elemento del cuerpo, justo bajo el header, antes del resumen del viaje, alertas, vehículo y servicios |
| Aspecto del bloque | Sin cambios de estilo: mismos campos, misma rejilla de 2 columnas en entrada (`sm:grid-cols-2`) y mismo apilado en salida; solo cambia la posición |
| Sticky | Header fijo arriba y footer fijo abajo; solo el cuerpo hace scroll. El bloque báscula/peso **no** es sticky |

## Decisiones adicionales (a validar si no convienen)

- **Alertas de bloqueo en entrada** ("sin servicios pendientes", "sin orígenes configurados"): se mantienen debajo del bloque báscula/peso, pero el botón de registrar ya las refleja deshabilitándose; si el usuario las considera críticas, subirlas por encima del bloque.
- **Salida**: "Fecha y hora de salida" y la franja Peso lleno / Peso vacío / Peso neto quedan inmediatamente después del bloque báscula/peso (siguen siendo lo más cercano al peso), y el resumen del viaje baja después de ellos.
- **Identificación del vehículo**: la placa y el viaje ya aparecen en la `DialogDescription` del header fijo, por lo que el operador siempre ve qué vehículo está pesando aunque el resumen baje.
- **Separación visual del header/footer**: borde inferior en el header y borde superior en el footer (el footer ya lo tiene), sobre el fondo del modal, para distinguirlos del cuerpo con scroll. Sin sombras animadas.
- **Móvil (Sheet inferior)**: mismo comportamiento: header y footer fijos, cuerpo con scroll; el footer respeta el safe-area inferior.
- **Foco al abrir**: sin cambios por defecto del diálogo; no se fuerza el foco al campo de báscula.
- **Cambio de contenedor**: el scroll se traslada del `ResponsiveDialogContent` al cuerpo del formulario; la altura máxima actual (`85vh` / `100svh - 2rem`) se conserva.
- **Componentes compartidos**: la estructura fija se resuelve sin alterar el comportamiento de otros modales que usan `DialogContent`/`DialogFooter`.

## Alcance funcional

### 1. Reorden del cuerpo
- Entrada: orden final = Báscula de entrada + Peso lleno (leer báscula) → resumen del viaje → alertas → Vehículo y conductor → servicios → Observaciones.
- Salida: orden final = Báscula de salida + Peso vacío (leer báscula) → Fecha y hora de salida → franja de pesos → resumen del viaje → Observaciones.
- Etiquetas, validaciones, mensajes de error, ayuda de capacidad máxima y estado del botón "Leer báscula" no cambian.
- El orden de tabulación sigue el orden visual: primero báscula y peso.

### 2. Header y footer fijos
- El header (título + descripción) permanece visible en la parte superior al hacer scroll.
- El footer (Cancelar + Registrar) permanece visible en la parte inferior al hacer scroll.
- Solo el cuerpo hace scroll vertical; no aparece doble scrollbar.
- Si el contenido cabe sin scroll, el modal se ve igual que hoy (sin espacios vacíos adicionales).
- El botón de registrar sigue enviando el formulario con Enter y con click, y respeta `disabled` (guardando, sin conexión, `cannotSubmit`).

### 3. Responsive y accesibilidad
- Escritorio: modal con `sm:max-w-5xl` (entrada) y `sm:max-w-[40rem]` (salida), sin cambios de ancho.
- Móvil: Sheet inferior con header y footer fijos; el contenido no queda tapado por el teclado virtual al enfocar el campo de peso.
- El título del modal sigue siendo el nombre accesible del diálogo; el foco queda atrapado dentro del modal como hoy.
- Los botones del footer son alcanzables con teclado sin tener que hacer scroll.

## Fuera de alcance
- Cambios al API, a `registerEntrySchema`/`registerExitSchema` o a la lógica de validación y cálculo de peso.
- Cambios en `weighing-fields.tsx` (`ScaleSelectField`, `WeightField`).
- Rediseño de campos, tarjetas por servicio, resumen o franja de pesos.
- Modal de detalle del viaje (`detailTrip`) y cualquier otro modal del repo.
- Hacer sticky el bloque báscula/peso.
- Cambiar el copy de títulos, descripciones o toasts.

## Criterios de aceptación
1. Al abrir "Registrar pesaje lleno", lo primero visible bajo el header es Báscula de entrada + Peso lleno con el botón de leer báscula.
2. Al abrir "Registrar pesaje vacío", lo primero visible bajo el header es Báscula de salida + Peso vacío con el botón de leer báscula.
3. En ambos modales el resumen del viaje, vehículo y servicios quedan debajo del bloque de báscula y peso.
4. Con contenido largo (varios servicios), al hacer scroll el header y el footer permanecen visibles y solo el cuerpo se desplaza.
5. Con contenido corto, el modal se ve sin scroll y sin huecos extra.
6. "Registrar pesaje lleno/vacío" funciona desde el footer fijo (click y Enter) y respeta sus estados deshabilitados.
7. "Leer báscula" sigue deshabilitado sin báscula seleccionada o sin conexión, y rellena el peso al leer.
8. En móvil (Sheet inferior) header y footer son fijos, no hay scroll horizontal y el campo de peso no queda oculto por el teclado.
9. Los errores de validación tras enviar (báscula, peso, campos de servicio) siguen mostrándose en el mismo lugar que antes.
10. Los demás modales del repo (formularios CRUD, detalle de viaje) no cambian de aspecto ni de comportamiento.

## Archivos impactados (referencia para implementación)
- `apps/web/src/components/forms/WeighingEntryForm.tsx`
- `apps/web/src/components/forms/WeighingExitForm.tsx`
- `apps/web/src/components/WeighingTab.tsx` (contenedores de los dos diálogos: el scroll pasa al cuerpo)
- Posible ajuste mínimo en `components/responsive-dialog.tsx` o `components/ui/dialog.tsx` si hace falta una variante sin afectar a los demás usos

## Pruebas esperadas
- `pnpm check-types` y `pnpm --filter web lint`.
- Verificación manual de UI por parte del usuario (no se automatiza navegador): escritorio y móvil, con un viaje de varios servicios y con uno solo, en ambos modales.
