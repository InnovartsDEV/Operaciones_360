# Requisitos EARS por tarea — Columna de cartera vencida en clientes

Spec: [`spec.md`](./spec.md) · Plan: [`plan.md`](./plan.md)

Cada tarea del plan tiene aquí sus requisitos verificables en notación EARS. Una tarea se da por hecha cuando todos sus requisitos se cumplen.

Plantillas usadas:

- **Ubicuo:** El sistema deberá …
- **Evento:** Cuando <evento>, el sistema deberá …
- **Estado:** Mientras <estado>, el sistema deberá …
- **No deseado:** Si <condición>, entonces el sistema deberá …
- **Opcional:** Donde <característica>, el sistema deberá …

---

## Fase 1 — Hook

### T1.1. `useClientsCartera`

- **T1.1-R1** (Ubicuo) El hook deberá vivir en `apps/web/src/hooks/use-clients-cartera.ts` y consumir `GET /api/siesa/clients/:clientId/cartera-status`.
- **T1.1-R2** (Evento) Cuando reciba una lista de `clientId`, el hook deberá consultar el estado de cada uno y exponer el resultado indexado por `clientId`.
- **T1.1-R3** (Ubicuo) La clave de consulta deberá incluir el `clientId` y compartir un prefijo común para poder invalidarla en bloque.
- **T1.1-R4** (Ubicuo) Cada consulta deberá usar `staleTime` de 2 minutos y `retry: false`.
- **T1.1-R5** (No deseado) Si una consulta falla por red o 404, entonces el hook deberá exponer ese cliente como no verificable sin afectar a los demás.
- **T1.1-R6** (Ubicuo) El hook no deberá importar código de `features/scheduling`.

---

## Fase 2 — Tabla de clientes

### T2.1. Columna "Cartera"

- **T2.1-R1** (Ubicuo) La tabla deberá mostrar una columna "Cartera" antes de "Estado".
- **T2.1-R2** (Estado) Mientras `hasOverdue` sea verdadero y `checkFailed` falso, la celda deberá mostrar un badge destructivo "Vencida".
- **T2.1-R3** (Estado) Mientras la consulta haya terminado con `hasOverdue` falso y `checkFailed` falso, la celda deberá mostrar un badge neutro "Al día".
- **T2.1-R4** (Estado) Mientras `checkFailed` sea verdadero o la consulta haya fallado, la celda deberá mostrar un badge outline "Sin verificar".
- **T2.1-R5** (Estado) Mientras la consulta del cliente esté en curso, la celda deberá mostrar un skeleton y la tabla deberá seguir siendo utilizable.
- **T2.1-R6** (Evento) Cuando cambie la página o la búsqueda, el sistema deberá consultar la cartera de los clientes visibles.
- **T2.1-R7** (Ubicuo) La columna deberá mostrarse sin requerir permisos adicionales a los de abrir `/clients`.
- **T2.1-R8** (Ubicuo) La columna deberá ser legible en modo claro y oscuro y en la vista móvil de `DataTable`.
- **T2.1-R9** (Ubicuo) Las demás columnas, acciones, paginación, búsqueda y formularios deberán permanecer sin cambios.

### T2.2. Invalidación al sincronizar

- **T2.2-R1** (Evento) Cuando la sincronización con Siesa termine con éxito, el sistema deberá invalidar las consultas de cartera de la tabla además de `clientsQueryKey`.
- **T2.2-R2** (No deseado) Si la sincronización falla, entonces el sistema no deberá invalidar las consultas de cartera.

---

## Fase 3 — Verificación

### T3.1. Tipos y lint

- **T3.1-R1** (Ubicuo) `pnpm check-types` y `pnpm lint` deberán pasar sin errores nuevos.

### T3.2. Revisión manual

- **T3.2-R1** (Evento) Cuando el usuario revise `/clients` con clientes con cartera vencida, al día y con Siesa caído, los criterios de aceptación 1 a 9 del spec deberán cumplirse.
