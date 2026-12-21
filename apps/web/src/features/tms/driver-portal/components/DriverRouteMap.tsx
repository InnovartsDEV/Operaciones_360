import { useQuery } from '@tanstack/react-query';
import { isScheduledServiceCompleted, type DriverRouteDetail } from '@repo/shared';
import { CheckCircle2, Factory } from 'lucide-react';
import { Map, MapMarker, MapPolyline, MapPopup, MapTileLayer, MapZoomControl } from '../../../../components/ui/map';
import { fetchRoadRoute } from '../../scheduling/lib/road-route';
import { FitPoints } from './FitPoints';
import { MapAutoResize } from './MapAutoResize';

const ROUTE_COLOR = '#055114';

export function DriverRouteMap({
    route,
    className = 'h-72',
    showDisposalSite = true,
}: {
    route: DriverRouteDetail;
    className?: string;
    showDisposalSite?: boolean;
}) {
    const located = route.stops.filter(
        (stop): stop is typeof stop & { lat: number; lng: number } => stop.lat !== null && stop.lng !== null,
    );
    const disposalSite =
        showDisposalSite &&
        route.disposalSite &&
        route.disposalSite.lat !== null &&
        route.disposalSite.lng !== null
            ? { name: route.disposalSite.name, lat: route.disposalSite.lat, lng: route.disposalSite.lng }
            : null;

    const points = [
        ...located.map((stop) => ({ lat: stop.lat, lng: stop.lng })),
        ...(disposalSite ? [{ lat: disposalSite.lat, lng: disposalSite.lng }] : []),
    ];

    const roadRoute = useQuery({
        queryKey: ['driver-route-road', route.id, points] as const,
        queryFn: () => fetchRoadRoute(points),
        enabled: points.length >= 2,
        retry: false,
        networkMode: 'offlineFirst',
    });

    if (points.length === 0) {
        return (
            <div
                className={`flex ${className} items-center justify-center rounded-md border border-dashed border-border text-sm text-muted-foreground`}
            >
                Ninguna parada tiene ubicación cargada todavía.
            </div>
        );
    }

    const straightLine: [number, number][] = points.map((p) => [p.lat, p.lng]);
    const hasRoadRoute = points.length >= 2 && !!roadRoute.data;
    const path = hasRoadRoute ? roadRoute.data! : straightLine;
    const fallbackCenter: [number, number] = straightLine[0];

    return (
        <div className={className}>
            <Map center={fallbackCenter} zoom={13} scrollWheelZoom className="z-0! min-h-0! border border-border">
                <MapTileLayer />
                <MapZoomControl />
                <MapAutoResize />
                <FitPoints points={straightLine} />
                {path.length >= 2 && (
                    <MapPolyline
                        positions={path}
                        fill={false}
                        className="fill-none"
                        pathOptions={{
                            color: ROUTE_COLOR,
                            weight: 4,
                            opacity: hasRoadRoute ? 0.9 : 0.55,
                            dashArray: hasRoadRoute ? undefined : '6 8',
                        }}
                    />
                )}
                {located.map((stop, index) => {
                    const isDone = stop.todayStatus !== null && isScheduledServiceCompleted(stop.todayStatus);
                    return (
                        <MapMarker
                            key={stop.id}
                            position={[stop.lat, stop.lng]}
                            icon={
                                <div
                                    className="flex size-6 items-center justify-center rounded-full border-2 border-background text-xs font-bold text-white"
                                    style={{ backgroundColor: isDone ? '#16a34a' : ROUTE_COLOR }}
                                >
                                    {isDone ? <CheckCircle2 className="size-3.5" /> : index + 1}
                                </div>
                            }
                        >
                            <MapPopup>
                                <span className="text-sm font-medium">{stop.clientName ?? stop.clientId}</span>
                            </MapPopup>
                        </MapMarker>
                    );
                })}
                {disposalSite && (
                    <MapMarker
                        position={[disposalSite.lat, disposalSite.lng]}
                        icon={
                            <div className="flex size-7 items-center justify-center rounded-full border-2 border-background bg-foreground text-background">
                                <Factory className="size-3.5" />
                            </div>
                        }
                    >
                        <MapPopup>
                            <span className="text-sm font-medium">{disposalSite.name}</span>
                        </MapPopup>
                    </MapMarker>
                )}
            </Map>
        </div>
    );
}
