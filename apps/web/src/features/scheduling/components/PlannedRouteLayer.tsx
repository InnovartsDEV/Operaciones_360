import { useQuery } from '@tanstack/react-query';
import type { PlannedRoute, PlannedStop } from '@repo/shared';
import { MapMarker, MapPolyline, MapPopup, MapTooltip } from '@/components/ui/map';
import { fetchRoadRoute } from '../lib/road-route';

const PLANNED_ROUTE_COLOR = '#7c3aed';

function PlannedStopMarker({ stop }: { stop: PlannedStop }) {
    const isEstimate = stop.locationSource === 'client_estimate';

    return (
        <MapMarker
            position={[stop.lat, stop.lng]}
            icon={
                <div
                    className="flex size-6 items-center justify-center rounded-md border-2 border-background text-xs font-bold text-white"
                    style={{
                        backgroundColor: PLANNED_ROUTE_COLOR,
                        borderStyle: isEstimate ? 'dashed' : undefined,
                        opacity: isEstimate ? 0.7 : 1,
                    }}
                >
                    {stop.sequence}
                </div>
            }
        >
            <MapTooltip>#{stop.sequence}</MapTooltip>
            <MapPopup>
                <div className="flex flex-col gap-0.5">
                    <span className="text-sm font-medium">
                        {stop.clientName ?? stop.label ?? stop.serviceNumber ?? stop.scheduledServiceId}
                    </span>
                    {stop.pickupTime && (
                        <span className="text-xs text-muted-foreground">
                            Hora: {stop.pickupTime}
                            {stop.durationMinutes ? ` (${stop.durationMinutes} min)` : ''}
                        </span>
                    )}
                    {stop.address && <span className="text-xs text-muted-foreground">{stop.address}</span>}
                    {isEstimate && (
                        <span className="text-xs italic text-muted-foreground">Ubicación aproximada</span>
                    )}
                </div>
            </MapPopup>
        </MapMarker>
    );
}

export function PlannedRouteLayer({ plannedRoute }: { plannedRoute: PlannedRoute }) {
    const points = plannedRoute.stops.map((stop) => ({ lat: stop.lat, lng: stop.lng }));
    const pointsKey = points.map((p) => `${p.lat},${p.lng}`).join('|');

    const roadRoute = useQuery({
        queryKey: ['route-road', 'planned', plannedRoute.vehicleId, plannedRoute.date, pointsKey] as const,
        queryFn: () => fetchRoadRoute(points),
        enabled: points.length >= 2,
        retry: false,
        networkMode: 'offlineFirst',
    });

    const straightLine: [number, number][] = points.map((p) => [p.lat, p.lng]);
    const hasRoadRoute = points.length >= 2 && !!roadRoute.data;
    const path = hasRoadRoute ? roadRoute.data! : straightLine;

    return (
        <>
            {path.length >= 2 && (
                <MapPolyline
                    positions={path}
                    fill={false}
                    className="fill-none stroke-[#7c3aed]"
                    pathOptions={{
                        color: PLANNED_ROUTE_COLOR,
                        weight: 5,
                        opacity: 0.95,
                        dashArray: '1 12',
                        lineCap: 'round',
                    }}
                />
            )}
            {plannedRoute.stops.map((stop) => (
                <PlannedStopMarker key={stop.scheduledServiceId} stop={stop} />
            ))}
        </>
    );
}
