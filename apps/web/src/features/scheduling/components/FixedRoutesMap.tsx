import { Fragment, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useMap } from 'react-leaflet';
import type { Client, DisposalSite, FixedRoute, FixedRouteStop, PlannedRoute } from '@repo/shared';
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
import { fetchRoadRoute } from '../lib/road-route';
import { PlannedRouteLayer } from './PlannedRouteLayer';
import { MapLegend } from './MapLegend';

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

function StopMarker({
    stop,
    order,
    color,
    dimmed,
}: {
    stop: FixedRouteStop;
    order: number;
    color: string;
    dimmed: boolean;
}) {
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
                    style={{ backgroundColor: color, opacity: dimmed ? 0.4 : 1 }}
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

type ClientDestinationSegment = { stop: FixedRouteStop; site: DisposalSite };

function buildClientDestinationSegments({
    located,
    clientDestinations,
    disposalSiteById,
    routeDisposalSiteId,
}: {
    located: FixedRouteStop[];
    clientDestinations: Record<string, string[]> | undefined;
    disposalSiteById: Map<string, DisposalSite>;
    routeDisposalSiteId: string | null;
}): ClientDestinationSegment[] {
    if (!clientDestinations) return [];
    return located.flatMap((stop) => {
        const siteIds = clientDestinations[stop.clientId] ?? [];
        return siteIds
            .filter((siteId) => siteId !== routeDisposalSiteId)
            .map((siteId) => disposalSiteById.get(siteId))
            .filter((site): site is DisposalSite => !!site && site.lat !== null && site.lng !== null)
            .map((site) => ({ stop, site }));
    });
}

function RouteLayer({
    route,
    color,
    strokeClass,
    disposalSite,
    dimmed,
    clientDestinationSegments,
}: {
    route: FixedRoute;
    color: string;
    strokeClass: string;
    disposalSite: DisposalSite | undefined;
    dimmed: boolean;
    clientDestinationSegments: ClientDestinationSegment[];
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
        networkMode: 'offlineFirst',
    });

    if (located.length === 0) return null;

    const straightLine: [number, number][] = points.map((p) => [p.lat, p.lng]);
    const hasRoadRoute = points.length >= 2 && !!roadRoute.data;
    const path = hasRoadRoute ? roadRoute.data! : straightLine;

    return (
        <>
            {path.length >= 2 && (
                <MapPolyline
                    positions={path}
                    fill={false}
                    className={`fill-none ${strokeClass}`}
                    pathOptions={{
                        color,
                        weight: 4,
                        opacity: dimmed ? 0.3 : hasRoadRoute ? 0.9 : 0.55,
                        dashArray: hasRoadRoute ? undefined : '6 8',
                    }}
                />
            )}
            {located.map((stop, index) => (
                <StopMarker key={stop.id} stop={stop} order={index + 1} color={color} dimmed={dimmed} />
            ))}
            {clientDestinationSegments.map(({ stop, site }) => (
                <Fragment key={`${stop.id}-${site.id}`}>
                    <MapPolyline
                        positions={[
                            [stop.lat as number, stop.lng as number],
                            [site.lat as number, site.lng as number],
                        ]}
                        fill={false}
                        className="fill-none stroke-[#64748b]"
                        pathOptions={{ color: '#64748b', weight: 3, opacity: 0.85, dashArray: '6 6' }}
                    />
                    <MapMarker
                        position={[site.lat as number, site.lng as number]}
                        icon={
                            <div className="flex size-6 items-center justify-center rounded-full border-2 border-background bg-slate-500 text-background">
                                <Factory className="size-3" />
                            </div>
                        }
                    >
                        <MapPopup>
                            <span className="text-sm font-medium">Destino final del cliente: {site.name}</span>
                        </MapPopup>
                    </MapMarker>
                </Fragment>
            ))}
            {destination && disposalSite && (
                <MapMarker
                    position={[destination.lat, destination.lng]}
                    icon={
                        <div
                            className="flex size-7 items-center justify-center rounded-full border-2 border-background bg-foreground text-background"
                            style={{ opacity: dimmed ? 0.6 : 1 }}
                        >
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
    showClientDestinations,
    clientDestinations,
    showPlannedRoute,
    plannedRoute,
}: {
    routes: FixedRoute[];
    colorByRouteId: Map<string, string>;
    strokeClassByRouteId: Map<string, string>;
    disposalSiteById: Map<string, DisposalSite>;
    selectedRouteId: string | null;
    showClientDestinations: boolean;
    clientDestinations: Record<string, string[]> | undefined;
    showPlannedRoute: boolean;
    plannedRoute: PlannedRoute | undefined;
}) {
    const selectedRoute = selectedRouteId ? routes.find((r) => r.id === selectedRouteId) : undefined;

    const located = selectedRoute
        ? selectedRoute.stops.filter((stop) => stop.lat !== null && stop.lng !== null)
        : [];
    const disposalSite =
        selectedRoute?.disposalSiteId ? disposalSiteById.get(selectedRoute.disposalSiteId) : undefined;
    const clientDestinationSegments = showClientDestinations
        ? buildClientDestinationSegments({
              located,
              clientDestinations,
              disposalSiteById,
              routeDisposalSiteId: selectedRoute?.disposalSiteId ?? null,
          })
        : [];

    const allPoints: [number, number][] = [
        ...located.map((stop): [number, number] => [stop.lat as number, stop.lng as number]),
        ...(disposalSite && disposalSite.lat !== null && disposalSite.lng !== null
            ? [[disposalSite.lat, disposalSite.lng] as [number, number]]
            : []),
        ...clientDestinationSegments.map(({ site }): [number, number] => [
            site.lat as number,
            site.lng as number,
        ]),
        ...(showPlannedRoute && plannedRoute
            ? plannedRoute.stops.map((stop): [number, number] => [stop.lat, stop.lng])
            : []),
    ];

    const fallbackCenter: [number, number] | null = (() => {
        for (const route of routes) {
            const stop = route.stops.find((s) => s.lat !== null && s.lng !== null);
            if (stop) return [stop.lat as number, stop.lng as number];
        }
        if (showPlannedRoute && plannedRoute && plannedRoute.stops.length > 0) {
            return [plannedRoute.stops[0].lat, plannedRoute.stops[0].lng];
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
                <FitAllBounds points={allPoints} />
                {selectedRoute && (
                    <RouteLayer
                        route={selectedRoute}
                        color={colorByRouteId.get(selectedRoute.id) ?? '#f97316'}
                        strokeClass={strokeClassByRouteId.get(selectedRoute.id) ?? 'stroke-[#f97316]'}
                        disposalSite={disposalSite}
                        dimmed={showPlannedRoute && !!plannedRoute}
                        clientDestinationSegments={clientDestinationSegments}
                    />
                )}
                {showPlannedRoute && plannedRoute && <PlannedRouteLayer plannedRoute={plannedRoute} />}
            </LeafletMapView>
            {selectedRoute && (
                <MapLegend
                    routeColor={colorByRouteId.get(selectedRoute.id) ?? '#f97316'}
                    showClientDestinations={showClientDestinations}
                    showPlannedRoute={showPlannedRoute && !!plannedRoute}
                />
            )}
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
