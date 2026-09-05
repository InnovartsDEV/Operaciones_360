import type { WasteRequest } from '@repo/shared';
import { Map, MapMarker, MapPopup, MapTileLayer, MapZoomControl } from './ui/map';

const DEFAULT_CENTER: [number, number] = [10.42, -75.51];
const DEFAULT_ZOOM = 8;

const dateFormatter = new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium' });

type PickupRequestsMapProps = {
    requests: WasteRequest[];
    frequencyName: (id: string | null) => string;
};

export function PickupRequestsMap({ requests, frequencyName }: PickupRequestsMapProps) {
    return (
        <div className="h-[60svh] lg:h-128">
            <Map center={DEFAULT_CENTER} zoom={DEFAULT_ZOOM} scrollWheelZoom className="z-0! min-h-0! border border-border">
                <MapTileLayer />
                <MapZoomControl />
                {requests.map((wr) => (
                    <MapMarker key={wr.id} position={[wr.pickupLat as number, wr.pickupLng as number]}>
                        <MapPopup>
                            <div className="flex flex-col gap-1 text-sm">
                                <span className="font-semibold">{wr.folio}</span>
                                <span>{wr.requesterName}</span>
                                <span>
                                    {[wr.pickupAddress, wr.pickupCity, wr.pickupDepartment]
                                        .filter(Boolean)
                                        .join(', ')}
                                </span>
                                <span>Frecuencia: {frequencyName(wr.pickupFrequencyId)}</span>
                                {wr.pickupStartDate && (
                                    <span>
                                        Inicio: {dateFormatter.format(new Date(wr.pickupStartDate))}
                                    </span>
                                )}
                            </div>
                        </MapPopup>
                    </MapMarker>
                ))}
            </Map>
        </div>
    );
}
