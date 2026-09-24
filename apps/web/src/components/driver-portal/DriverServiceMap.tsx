import type { DriverDisposalSite } from '@repo/shared';
import { Factory, MapPinIcon } from 'lucide-react';
import { Map, MapMarker, MapPopup, MapTileLayer, MapZoomControl } from '../ui/map';
import { FitPoints } from './FitPoints';
import { MapAutoResize } from './MapAutoResize';

export function DriverServiceMap({
    lat,
    lng,
    label,
    destinations = [],
    className = 'h-64',
}: {
    lat: number;
    lng: number;
    label: string;
    destinations?: DriverDisposalSite[];
    className?: string;
}) {
    const located = destinations.filter(
        (site): site is DriverDisposalSite & { lat: number; lng: number } => site.lat !== null && site.lng !== null,
    );
    const points: [number, number][] = [[lat, lng], ...located.map((site): [number, number] => [site.lat, site.lng])];

    return (
        <div className={className}>
            <Map center={[lat, lng]} zoom={15} scrollWheelZoom className="z-0! min-h-0! border border-border">
                <MapTileLayer />
                <MapZoomControl />
                <MapAutoResize />
                {located.length > 0 && <FitPoints points={points} />}
                <MapMarker position={[lat, lng]} icon={<MapPinIcon className="size-8 fill-primary/20 text-primary" />}>
                    <MapPopup>
                        <span className="text-sm font-medium">{label}</span>
                    </MapPopup>
                </MapMarker>
                {located.map((site) => (
                    <MapMarker
                        key={site.id}
                        position={[site.lat, site.lng]}
                        icon={
                            <div className="flex size-7 items-center justify-center rounded-full border-2 border-background bg-foreground text-background">
                                <Factory className="size-3.5" />
                            </div>
                        }
                    >
                        <MapPopup>
                            <span className="text-sm font-medium">{site.name}</span>
                        </MapPopup>
                    </MapMarker>
                ))}
            </Map>
        </div>
    );
}
