import type { DriverDisposalCell } from '@repo/shared';
import { Factory, Truck } from 'lucide-react';
import { useDriverPosition } from '../lib/driver-portal';
import { Map, MapMarker, MapPolyline, MapPopup, MapTileLayer, MapZoomControl } from '../../../../components/ui/map';
import { FitPoints } from './FitPoints';
import { MapAutoResize } from './MapAutoResize';

type LocatedCell = DriverDisposalCell & { lat: number; lng: number };

export function DriverDisposalCellMap({ cells, className = 'h-56' }: { cells: DriverDisposalCell[]; className?: string }) {
    const located = cells.filter((cell): cell is LocatedCell => cell.lat !== null && cell.lng !== null);
    const position = useDriverPosition();
    if (located.length === 0) return null;

    const points: [number, number][] = [
        ...located.map((cell): [number, number] => [cell.lat, cell.lng]),
        ...(position ? [[position.lat, position.lng] as [number, number]] : []),
    ];

    return (
        <div className={className}>
            <Map
                center={[located[0].lat, located[0].lng]}
                zoom={15}
                scrollWheelZoom
                className="z-0! min-h-0! border border-border"
            >
                <MapTileLayer />
                <MapZoomControl />
                <MapAutoResize />
                <FitPoints points={points} />
                {position && (
                    <>
                        {located.map((cell) => (
                            <MapPolyline
                                key={`line-${cell.id}`}
                                positions={[
                                    [position.lat, position.lng],
                                    [cell.lat, cell.lng],
                                ]}
                                pathOptions={{ dashArray: '6 8', weight: 3 }}
                            />
                        ))}
                        <MapMarker
                            position={[position.lat, position.lng]}
                            icon={
                                <div className="flex size-7 items-center justify-center rounded-full border-2 border-background bg-primary text-primary-foreground">
                                    <Truck className="size-3.5" />
                                </div>
                            }
                        >
                            <MapPopup>
                                <span className="text-sm font-medium">Tu posición</span>
                            </MapPopup>
                        </MapMarker>
                    </>
                )}
                {located.map((cell) => (
                    <MapMarker
                        key={cell.id}
                        position={[cell.lat, cell.lng]}
                        icon={
                            <div className="flex size-7 items-center justify-center rounded-full border-2 border-background bg-foreground text-background">
                                <Factory className="size-3.5" />
                            </div>
                        }
                    >
                        <MapPopup>
                            <span className="text-sm font-medium">{cell.name}</span>
                        </MapPopup>
                    </MapMarker>
                ))}
            </Map>
        </div>
    );
}
