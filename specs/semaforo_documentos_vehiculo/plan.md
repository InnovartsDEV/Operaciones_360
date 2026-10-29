# Plan de implementación — Semáforo de documentos del vehículo

Spec: [`spec.md`](./spec.md) · Requisitos EARS por tarea: [`tasks.md`](./tasks.md)

## Reglas de ejecución

- Cada tarea se delega a un **subagente Sonnet**; Claude audita el código resultante y corrige errores antes de marcarla.
- **Antes de iniciar cada tarea se pregunta al usuario** si se procede (o si hay ajustes), salvo que el usuario pida ejecutar todo seguido.
- Al cerrar una tarea: marcar el checkbox y anotar desvíos en "Notas" de la tarea.
- **Git lo maneja el usuario**: no se crean ramas ni commits.
- Sin comentarios en el código. Sin automatización de navegador: se verifica con `tsc`/`eslint` y la prueba visual la hace el usuario.

## Decisiones adicionales (plan)

- Todo es frontend; no hay cambios de API ni de `@repo/shared` (el `status` por documento ya viene calculado).
- La lógica de prioridad vive en una función pura de `apps/web/src/lib/vehicle-documents.ts`; los estilos reutilizan `VEHICLE_DOCUMENT_STATUS_CLASS`.
- Orden: verificación del dato → lógica → componente → selectores → verificación.

---

## Fase 1 — Dato y lógica

- [x] **T1. Verificar que el listado de vehículos trae los documentos**
  - Leer `vehicles.controller.ts` (`findAll`) y confirmar que cada vehículo sale con `documents: VehicleDocumentView[]` calculados. Solo si no los trae, exponerlos con `toVehicleDocumentViews` igual que el detalle.
  - Hecho cuando: queda confirmado (o corregido) que `GET /api/vehicles` devuelve `documents` por vehículo.
  - Notas: Confirmado: `findAll` del controlador mapea cada vehículo con `VehicleDocumentsService.toResponse`; sin cambios.

- [x] **T2. Función de resumen semáforo**
  - `apps/web/src/lib/vehicle-documents.ts`: función pura (p. ej. `summarizeVehicleDocumentsTraffic`) que devuelve `{ level, label }` con la prioridad expirados > faltan documentos > al día; `documents` vacío/ausente → amarillo. Tipo exportado para el nivel y mapa de clases por nivel que reutilice las clases verde/ámbar/rojo existentes.
  - No modificar `summarizeVehicleDocuments`.
  - Hecho cuando: `tsc -b` y eslint limpios; la función cubre los casos del spec.
  - Notas:

---

## Fase 2 — Interfaz

- [x] **T3. Componente pastilla de documentos**
  - Nuevo componente (punto de color + texto `doc: …`) que recibe `documents` y usa T2. Ubicación según el patrón existente (`features/scheduling/components/` o `components/vehicle/`); exportar desde el `index.ts` del feature si queda ahí.
  - Hecho cuando: renderiza las tres variantes en claro/oscuro, en una sola línea.
  - Notas:

- [x] **T4. Selector del servicio puntual**
  - `ScheduledServiceForm.tsx`: el `SelectItem` del vehículo muestra `placa — nombre` + pastilla al lado de la placa.
  - Hecho cuando: cada ítem muestra su estado; elegir un vehículo funciona igual.
  - Notas:

- [x] **T5. Selector de la ruta fija**
  - `FixedRouteForm.tsx`: mismo cambio en `#route-vehicle`.
  - Hecho cuando: cada ítem muestra su estado; el formulario guarda igual.
  - Notas:

---

## Fase 3 — Verificación

- [x] **T6. Verificación final**
  - `pnpm --filter web exec tsc -b`, `pnpm --filter web exec eslint` sobre lo tocado, `pnpm check-types`.
  - Revisión manual (usuario): `/route-schedule` o el flujo de servicio puntual y `/fixed-routes`, con vehículos de cada caso; confirmar `/vehicles` sin cambios.
  - Hecho cuando: criterios de aceptación 1 a 9 cumplidos.
  - Notas: `tsc -b` y eslint de lo tocado limpios. El badge aparece también en el trigger del selector. **Pendiente del usuario:** prueba visual en servicio puntual y ruta fija con vehículos de cada caso.
