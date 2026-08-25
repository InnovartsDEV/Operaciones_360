import { useQuery } from '@tanstack/react-query';
import type { Client, DisposalSite, FixedRoute, FixedRouteStop } from '@repo/shared';
import { AlertTriangle, Factory } from 'lucide-react';
import { apiClient } from '@/lib/api-client';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Map, MapMarker, MapPolyline, MapPopup, MapTileLayer, MapZoomControl } from '@/components/ui/map';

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

function StopMarker({ stop, order }: { stop: FixedRouteStop; order: number }) {
    const { data: client } = useQuery({
        queryKey: ['client', stop.clientId] as const,
        queryFn: () => apiClient.get<Client>(`/api/clients/${stop.clientId}`),
    });

    if (stop.lat === null || stop.lng === null) return null;

    return (
        <MapMarker
            position={[stop.lat, stop.lng]}
            icon={
                <div className="flex size-6 items-center justify-center rounded-full border-2 border-background bg-primary text-xs font-bold text-primary-foreground">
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

function RouteMapContent({ fixedRoute }: { fixedRoute: FixedRoute }) {
    const located = fixedRoute.stops.filter((stop) => stop.lat !== null && stop.lng !== null);
    const stopPoints = located.map((stop) => ({ lat: stop.lat as number, lng: stop.lng as number }));

    const { data: disposalSite } = useQuery({
        queryKey: ['disposal-site', fixedRoute.disposalSiteId] as const,
        queryFn: () => apiClient.get<DisposalSite>(`/api/disposal-sites/${fixedRoute.disposalSiteId}`),
        enabled: !!fixedRoute.disposalSiteId,
    });
    const destination =
        disposalSite && disposalSite.lat !== null && disposalSite.lng !== null
            ? { lat: disposalSite.lat, lng: disposalSite.lng }
            : null;

    const points = destination ? [...stopPoints, destination] : stopPoints;

    const roadRoute = useQuery({
        queryKey: ['route-road', fixedRoute.id, points] as const,
        queryFn: () => fetchRoadRoute(points),
        enabled: points.length >= 2,
        retry: false,
    });

    if (located.length < 2) {
        return (
            <p className="py-8 text-center text-sm text-muted-foreground">
                Se necesitan al menos 2 paradas con ubicación para trazar la ruta.
            </p>
        );
    }

    const straightLine: [number, number][] = points.map((p) => [p.lat, p.lng]);
    const path = roadRoute.data ?? straightLine;
    const center = straightLine[0];

    return (
        <div className="flex flex-col gap-2">
            {roadRoute.isError && (
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <AlertTriangle className="size-3.5" />
                    No se pudo calcular la ruta por calles; se muestra línea recta entre paradas.
                </p>
            )}
            <div className="h-96">
                <Map center={center} zoom={12} scrollWheelZoom className="z-0! min-h-0! border border-border">
                    <MapTileLayer />
                    <MapZoomControl />
                    <MapPolyline positions={path} fill={false} className="fill-none stroke-primary" />
                    {located.map((stop, index) => (
                        <StopMarker key={stop.id} stop={stop} order={index + 1} />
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
                </Map>
            </div>
        </div>
    );
}

export function RouteMapDialog({ fixedRoute, onClose }: { fixedRoute: FixedRoute | null; onClose: () => void }) {
    return (
        <Dialog open={!!fixedRoute} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="sm:max-w-3xl">
                <DialogHeader>
                    <DialogTitle>{fixedRoute?.name ?? 'Ruta fija'} — mapa</DialogTitle>
                    <DialogDescription>
                        Camino sugerido por calles entre las paradas, en el orden configurado.
                    </DialogDescription>
                </DialogHeader>
                {fixedRoute && <RouteMapContent fixedRoute={fixedRoute} />}
            </DialogContent>
        </Dialog>
    );
}
