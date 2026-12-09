import { createFileRoute } from '@tanstack/react-router';
import { requirePermission } from '../lib/route-guards';
import { TariffsPage, type TariffsSearch, searchString } from '../features/tms/tariffs/pages/TariffsPage';

export const Route = createFileRoute('/tariffs')({
    validateSearch: (search: Record<string, unknown>): TariffsSearch => ({
        crear: search.crear === 'residuo' || search.crear === 'vehiculo' ? search.crear : undefined,
        wasteTypeId: searchString(search.wasteTypeId),
        tratamientoId: searchString(search.tratamientoId),
        measurementUnitId: searchString(search.measurementUnitId),
        vehicleTypeId: searchString(search.vehicleTypeId),
        volverSolicitud: searchString(search.volverSolicitud),
    }),
    beforeLoad: async ({ context }) => {
        await requirePermission(context.queryClient, 'tariff');
    },
    component: TariffsPage,
});
