import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useMap } from 'react-leaflet';
import type { Client, DisposalSite, FixedRoute, FixedRouteStop } from '@repo/shared';
import { Factory, MousePointerClick } from 'lucide-react';
import { apiClient } from '@/lib/api-client';
import {
    Map as LeafletMapView,
    MapMarker,
    MapPolyline,
    MapPopup,
    MapTileLayer,
    MapZoomControl,
    useLeaflet,
} from '@/components/ui/map';

type OsrmGeometry = { routes?: { geometry?: { coordinates?: [number, number][] } }[] };

async function fetchRoadRoute(points: { lat: number; lng: number }[]): Promise<[number, number][] | null> {
    const path = points.map((p) => `${p.lng},${p.lat}`).join(';');
    const response = await fetch(
        `https://router.project-osrm.org/route/v1/driving/${path}?overview=full&geometries=geojson`,
    );
    if (!response.ok) throw new Error('osrm_failed');
    const data = (await response.json()) as OsrmGeometry;
    const geometry = data.routes?.[0]?.geometry?.coordinates;
    if (!geometry) throw new Error('no_geometry');
    return geometry.map(([lng, lat]) => [lat, lng]);
}

function FitAllBounds({ points }: { points: [number, number][] }) {
    const map = useMap();
    const { L } = useLeaflet();
    const key = points.map((p) => p.join(',')).join('|');

    useEffect(() => {
        if (!L || points.length === 0) return;
        const timeout = setTimeout(() => {
            map.invalidateSize();
            if (points.length === 1) {
                map.setView(points[0], 13);
                return;
            }
            map.fitBounds(L.latLngBounds(points), { padding: [40, 40] });
        }, 250);
        return () => clearTimeout(timeout);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [L, map, key]);

    return null;
}

function StopMarker({ stop, order, color }: { stop: FixedRouteStop; order: number; color: string }) {
    const { data: client } = useQuery({
        queryKey: ['client', stop.clientId] as const,
        queryFn: () => apiClient.get<Client>(`/api/clients/${stop.clientId}`),
    });

    if (stop.lat === null || stop.lng === null) return null;

    return (
        <MapMarker
            position={[stop.lat, stop.lng]}
            icon={
                <div
                    className="flex size-6 items-center justify-center rounded-full border-2 border-background text-xs font-bold text-white"
                    style={{ backgroundColor: color }}
                >
                    {order}
                </div>
            }
        >
            <MapPopup>
                <span className="text-sm font-medium">{client?.name ?? stop.clientId}</span>
            </MapPopup>
        </MapMarker>
    );
}

function RouteLayer({
    route,
    color,
    strokeClass,
    disposalSite,
}: {
    route: FixedRoute;
    color: string;
    strokeClass: string;
    disposalSite: DisposalSite | undefined;
}) {
    const located = route.stops.filter((stop) => stop.lat !== null && stop.lng !== null);
    const stopPoints = located.map((stop) => ({ lat: stop.lat as number, lng: stop.lng as number }));
    const destination =
        disposalSite && disposalSite.lat !== null && disposalSite.lng !== null
            ? { lat: disposalSite.lat, lng: disposalSite.lng }
            : null;
    const points = destination ? [...stopPoints, destination] : stopPoints;

    const roadRoute = useQuery({
        queryKey: ['route-road', route.id, points] as const,
        queryFn: () => fetchRoadRoute(points),
        enabled: points.length >= 2,
        retry: false,
    });

    const allPoints: [number, number][] = points.map((p) => [p.lat, p.lng]);

    if (located.length === 0) return null;

    const straightLine: [number, number][] = points.map((p) => [p.lat, p.lng]);
    const path = points.length >= 2 ? (roadRoute.data ?? straightLine) : straightLine;

    return (
        <>
            <FitAllBounds points={allPoints} />
            {path.length >= 2 && (
                <MapPolyline
                    positions={path}
                    fill={false}
                    className={`fill-none ${strokeClass}`}
                    pathOptions={{ color, weight: 4, opacity: 0.9 }}
                />
            )}
            {located.map((stop, index) => (
                <StopMarker key={stop.id} stop={stop} order={index + 1} color={color} />
            ))}
            {destination && disposalSite && (
                <MapMarker
                    position={[destination.lat, destination.lng]}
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
        </>
    );
}

export function FixedRoutesMap({
    routes,
    colorByRouteId,
    strokeClassByRouteId,
    disposalSiteById,
    selectedRouteId,
}: {
    routes: FixedRoute[];
    colorByRouteId: Map<string, string>;
    strokeClassByRouteId: Map<string, string>;
    disposalSiteById: Map<string, DisposalSite>;
    selectedRouteId: string | null;
}) {
    const selectedRoute = selectedRouteId ? routes.find((r) => r.id === selectedRouteId) : undefined;

    const fallbackCenter: [number, number] | null = (() => {
        for (const route of routes) {
            const stop = route.stops.find((s) => s.lat !== null && s.lng !== null);
            if (stop) return [stop.lat as number, stop.lng as number];
        }
        return null;
    })();

    if (!fallbackCenter) {
        return (
            <div className="flex h-full min-h-96 items-center justify-center rounded-md border border-dashed border-border text-sm text-muted-foreground">
                Ninguna ruta fija tiene ubicaciones cargadas todavía.
            </div>
        );
    }

    return (
        <div className="relative h-full">
            <LeafletMapView
                center={fallbackCenter}
                zoom={12}
                scrollWheelZoom
                className="z-0! min-h-0! border border-border"
            >
                <MapTileLayer />
                <MapZoomControl />
                {selectedRoute && (
                    <RouteLayer
                        route={selectedRoute}
                        color={colorByRouteId.get(selectedRoute.id) ?? '#f97316'}
                        strokeClass={strokeClassByRouteId.get(selectedRoute.id) ?? 'stroke-[#f97316]'}
                        disposalSite={
                            selectedRoute.disposalSiteId ? disposalSiteById.get(selectedRoute.disposalSiteId) : undefined
                        }
                    />
                )}
            </LeafletMapView>
            {!selectedRoute && (
                <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
                    <div className="flex items-center gap-2 rounded-md border border-border bg-background/90 px-3 py-2 text-sm text-muted-foreground shadow-sm">
                        <MousePointerClick className="size-4" />
                        Selecciona una ruta para ver su trazado
                    </div>
                </div>
            )}
        </div>
    );
}
