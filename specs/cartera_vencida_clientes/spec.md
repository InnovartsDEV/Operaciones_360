# Columna de cartera vencida en la tabla de clientes

## Historia de usuario

En la vista de clientes (`/clients`) no se ve qué clientes tienen cartera vencida en Siesa; hay que abrir el estado de cuenta de cada uno. El usuario necesita una columna nueva en la tabla que indique, por cliente, si tiene cartera vencida o no.

## Contexto técnico (estado actual)

- `apps/web/src/routes/clients.tsx` arma la tabla con `DataTable` y `columns` (`useMemo<ColumnDef<Client>[]>`): Código, Documento, Nombre, Miembro asignado, Estado, Acciones. La lista es paginada en servidor (`GET /api/clients?search&limit&offset`, 20 por página).
- Ya existe `GET /api/siesa/clients/:clientId/cartera-status` (`SiesaController.carteraStatus` → `SiesaAccountStatementService.carteraStatusForClient`): devuelve `{ hasOverdue, checkFailed }`, valida pertenencia a la organización, no exige `siesa:read` y no devuelve montos ni facturas.
- "Vencida" ya se define en `hasOverdueBalance` (`siesa/domain/account-statement-cartera.ts`): `saldo > 0 && diasvencidos > 0`.
- `Client.creditStatus` y `Client.daysDelinquent` existen en la tabla pero la sincronización con Siesa los omite (`siesa-clients-sync.service.ts`, `.omit({ creditStatus, daysDelinquent })`), así que **no son confiables** para esta columna.
- `features/scheduling/integration/client-cartera.ts` ya consume ese endpoint (`useClientCartera`, `useClientsOverdueCount`), pero pertenece al módulo de programación; `clients.tsx` es del contexto bioger-360, que no usa la convención `features/`.
- `WasteRequestCarteraStatus` (`{ hasOverdue, checkFailed }`) ya existe en `@repo/shared`.

## Decisiones confirmadas

| Tema | Decisión |
|---|---|
| Dónde se muestra | Tabla de `/clients`, columna nueva |
| Contenido | Indicar si el cliente tiene cartera vencida o no |

## Decisiones adicionales (a validar si no convienen)

- **Fuente del dato**: consulta en vivo a Siesa por cliente vía el endpoint existente `cartera-status`; no se usan `creditStatus`/`daysDelinquent` por no estar sincronizados.
- **Sin cambios de backend ni de `packages/shared`**: se reutiliza el endpoint y el tipo existentes.
- **Consulta por fila visible**: una petición por cada cliente de la página (máximo 20) con `useQueries`; clave de consulta y hook propios en `apps/web/src/hooks/`, sin importar nada de `features/scheduling`.
- **Estados de la celda**: cargando (skeleton) / "Vencida" (badge destructivo) / "Al día" (badge neutro) / "Sin verificar" (badge outline, cuando Siesa falla).
- **Caché**: `staleTime` de 2 minutos y `retry: false`, igual que el hook de programación; sin caché nueva en servidor.
- **Permiso**: la columna la ven todos los roles que pueden abrir `/clients` (el endpoint no exige permiso extra y no expone detalle).
- **Solo lectura**: la columna no ordena ni filtra; no hay filtro "solo con cartera vencida" (ver fuera de alcance).
- **Sincronizar con Siesa**: tras sincronizar, la columna se vuelve a consultar (se invalida la clave del hook junto a `clientsQueryKey`).
- **Falla de la petición** (red, 404): la celda muestra "Sin verificar"; no rompe la tabla.

## Alcance funcional

### Frontend
- Hook `useClientsCartera(clientIds)` en `apps/web/src/hooks/use-clients-cartera.ts` que devuelve el estado por `clientId`.
- Columna "Cartera" en `clients.tsx`, antes de "Estado", con los cuatro estados de celda.
- Invalidación del hook al sincronizar con Siesa.

## Fuera de alcance
- Filtro o orden por cartera vencida (exigiría persistir el dato o un endpoint por lote en servidor).
- Endpoint por lote, caché en servidor o cambios en `SiesaAccountStatementService`/`SiesaController`.
- Mostrar montos, facturas o días de mora; el estado de cuenta sigue en su panel actual.
- Persistir el resultado en `Client.creditStatus`/`daysDelinquent` o cambiar el esquema Prisma.
- Cambios en `packages/shared`, `features/scheduling/`, solicitudes de residuos, portal del cliente o asistente IA.
- Cambios en `specs/servicios_atrasados/` y en los archivos que ese trabajo toca (`route-schedule.tsx`, `schedule-labels.ts`, driver portal).

## Criterios de aceptación
1. La tabla de `/clients` muestra una columna "Cartera".
2. Un cliente con saldo vencido en Siesa muestra "Vencida".
3. Un cliente sin saldo vencido muestra "Al día".
4. Mientras se consulta, la celda muestra un indicador de carga y la tabla ya es utilizable.
5. Si Siesa falla para un cliente, su celda muestra "Sin verificar" y las demás no se afectan.
6. Al cambiar de página o de búsqueda, la columna refleja los clientes visibles.
7. Un usuario sin `siesa:read` que puede abrir `/clients` ve la columna.
8. Tras "Sincronizar con Siesa", la columna se actualiza.
9. Crear, editar, activar/desactivar, tarifas, estado de cuenta y portal funcionan igual que antes.

## Archivos impactados (referencia para implementación)
- `apps/web/src/hooks/use-clients-cartera.ts` (nuevo)
- `apps/web/src/routes/clients.tsx`

Coordinación: el otro agente trabaja en `specs/servicios_atrasados/` (programación y portal del conductor). Este spec solo toca los dos archivos de arriba.

## Pruebas esperadas
- `pnpm check-types` y `pnpm lint` en `apps/web`.
- Verificación manual de UI por parte del usuario (no se automatiza navegador): cliente vencido, al día, Siesa caído, paginación, búsqueda, sincronización, usuario sin `siesa:read`.
