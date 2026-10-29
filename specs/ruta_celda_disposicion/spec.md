# Ruta a la celda de disposición (portal del conductor)

## Historia de usuario

Como conductor, cuando mi vehículo ya ingresó a báscula en el sitio de disposición, quiero ver en qué celda(s) debo descargar, qué residuo va en cada una y cómo llegar, para dejar el residuo en el lugar correcto sin preguntar en planta.

Origen: CU-02 · "Se le muestra al conductor la Ruta de ubicación del residuo Celda de disposición".

## Contexto técnico (estado actual)

**Ya existe:**
- La celda de disposición es el `disposalSiteId` de cada `DisposalTripEntry`; la asigna la báscula en el ingreso (`registerEntry`) a partir del par residuo + tratamiento (`TratamientoTipoResiduo`). `DisposalSite` tiene `name`, `address`, `schedule`, `lat`, `lng`.
- `GET /api/driver-portal/disposal` (`DriverPortalService.getDisposal`, `driver-portal.service.ts`) ya devuelve, con el viaje en `EN_PLANTA` o `FINALIZADO`, los sitios de las entradas del viaje en `sites`. `DISPOSAL_TRIP_SELECT` solo trae `entries.disposalSiteId` (sin residuo).
- `DriverDisposalBanner.tsx` (pestaña Hoy) solo lista sitios cuando el estado es `GO_TO_DISPOSAL`; en `EN_PLANTA` muestra el texto "Ingreso a báscula registrado… Descarga y pasa por la báscula de salida." sin celdas.
- `DriverServiceMap.tsx` dibuja mapa (Leaflet, `components/ui/map`) con la posición del conductor (`useDriverPosition`) y destinos; se carga con `lazy`. `parameterNames()` en el servicio resuelve nombres de residuos (`Parameter`).
- `useDriverDisposal` refresca con `DISPOSAL_REFRESH_MS`.

**No existe:**
- Relación celda ↔ residuos en la respuesta del conductor.
- Mapa hacia la celda.

## Decisiones confirmadas

| Tema | Decisión |
|---|---|
| Presentación | Mapa dentro de la app con pin por celda en su `lat`/`lng` y la posición del conductor (línea recta), igual que las demás vistas con mapa (`DriverRouteMap`, `ScheduleServiceDetailDialog`). **Sin** navegación externa (Google Maps/Waze) por ahora |
| Varias celdas | Cada celda lista los tipos de residuo que se descargan en ella |
| Ubicación | Solo en el banner de disposición de la pestaña Hoy, en estado `EN_PLANTA` |

## Decisiones adicionales (a validar si no convienen)

### Contrato
- Nuevo tipo `DriverDisposalCell = DriverDisposalSite & { wasteTypes: { id: string; name: string }[] }`.
- `DriverDisposal` (variante no `NONE`) gana `cells: DriverDisposalCell[]`. Se llena solo en `EN_PLANTA`; en `GO_TO_DISPOSAL` y `FINALIZADO` es `[]`. `sites` **no cambia** (compatibilidad con el banner y pruebas existentes).
- Orden de `cells`: por nombre de celda; residuos por nombre.
- Entradas sin `disposalSiteId` no generan celda (caso ya cubierto por `bascula_sin_celda`).

### API
- `DISPOSAL_TRIP_SELECT.entries` agrega `wasteTypeId`.
- `getDisposal` en `EN_PLANTA` agrupa entradas por `disposalSiteId`, resuelve nombres de residuo con `parameterNames` y arma `cells`. Sin consultas nuevas aparte de esa.

### UI
- `DriverDisposalBanner`, estado `EN_PLANTA`:
  - Titular: "Dirígete a la celda {nombre}" (una celda) o "Descarga en {n} celdas" (varias). Texto de detalle se mantiene (ingreso registrado, pasar por báscula de salida).
  - Lista de celdas: nombre, dirección, horario y residuos (chips o texto "Residuos: A, B"). Celda sin `lat`/`lng` → texto "Sin coordenadas." (mismo texto que `ScheduleServiceDetailDialog`).
  - Mapa (lazy, nuevo `DriverDisposalCellMap`): pin de cada celda en su `lat`/`lng` y la posición del conductor, línea punteada conductor → celda. Sin celdas con coordenadas → no se renderiza mapa.
- `GO_TO_DISPOSAL` y `FINALIZADO` no cambian.

## Alcance funcional
1. **Contrato**: `DriverDisposalCell` y `cells` en `DriverDisposal` (`@repo/shared`).
2. **API**: residuo por entrada en el select y armado de `cells` en `getDisposal`.
3. **UI**: banner `EN_PLANTA` con lista de celdas, residuos y mapa.

## Fuera de alcance
- Navegación externa (Google Maps/Waze) y ruta real por calles.
- Mostrar la celda en el detalle de servicio.
- Confirmación "descargado en celda" (spec `descarga_celda_conductor`).
- Cambios en báscula (`registerEntry`/`registerExit`) o en la asignación de celdas.
- Planos internos de la planta.

## Criterios de aceptación
1. Con el viaje en `EN_PLANTA` y una celda asignada, el banner de Hoy muestra el nombre de la celda, su dirección/horario y los residuos que van en ella.
2. Con varias celdas, se listan todas, cada una con sus residuos, ordenadas por nombre.
3. El mapa muestra un pin por celda en su latitud/longitud y la posición del conductor cuando hay permiso de ubicación.
4. Una celda sin coordenadas aparece en la lista con "Sin coordenadas." y sin pin.
5. Sin coordenadas en ninguna celda no aparece mapa.
6. En `GO_TO_DISPOSAL` y `FINALIZADO` el banner se ve igual que hoy.
7. `sites` sigue llegando igual que antes; no se crean ni modifican viajes ni servicios.

## Archivos impactados (referencia)
- `packages/shared/src/entities/driver-portal.ts`
- `apps/api/src/modules/route-scheduling/driver-portal/application/driver-portal.service.ts` (+ ajuste de fixtures en `driver-portal.service.spec.ts` si el mock no expone `parameter.findMany`)
- `apps/web/src/components/driver-portal/DriverDisposalBanner.tsx`, nuevo `DriverDisposalCellMap.tsx`

## Pruebas
- Verificación final: `pnpm check-types`, lint web/api, `pnpm --filter api test` (suite existente, sin pruebas unitarias nuevas).
- Revisión manual del usuario.
