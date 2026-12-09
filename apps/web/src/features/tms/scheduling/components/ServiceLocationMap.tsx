import { Factory, MapPinIcon } from 'lucide-react';
import { Map, MapMarker, MapPopup, MapTileLayer, MapZoomControl } from '@/components/ui/map';
import { MapAutoResize } from '@/features/tms/driver-portal/components/MapAutoResize';
import { FitPoints } from '@/features/tms/driver-portal/components/FitPoints';

export type MapPoint = { lat: number; lng: number; label: string };

export function ServiceLocationMap({ service, site }: { service: MapPoint | null; site: MapPoint | null }) {
    const center = service ?? site;
    if (!center) return null;
    const points: [number, number][] = [service, site]
        .filter((point): point is MapPoint => point !== null)
        .map((point) => [point.lat, point.lng]);

    return (
        <div className="h-72 w-full lg:h-auto lg:min-h-80 lg:flex-1">
            <Map center={[center.lat, center.lng]} zoom={15} scrollWheelZoom className="z-0! min-h-0! border border-border">
                <MapTileLayer />
                <MapZoomControl />
                <MapAutoResize />
                <FitPoints points={points} />
                {service && (
                    <MapMarker
                        position={[service.lat, service.lng]}
                        icon={<MapPinIcon className="size-8 fill-primary/20 text-primary" />}
                    >
                        <MapPopup>
                            <span className="text-sm font-medium">{service.label}</span>
                        </MapPopup>
                    </MapMarker>
                )}
                {site && (
                    <MapMarker
                        position={[site.lat, site.lng]}
                        icon={
                            <div className="flex size-7 items-center justify-center rounded-full border-2 border-background bg-foreground text-background">
                                <Factory className="size-3.5" />
                            </div>
                        }
                    >
                        <MapPopup>
                            <span className="text-sm font-medium">{site.label}</span>
                        </MapPopup>
                    </MapMarker>
                )}
            </Map>
        </div>
    );
}
