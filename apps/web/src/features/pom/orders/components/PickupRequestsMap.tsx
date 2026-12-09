import type { WasteRequest } from '@repo/shared';
import { formatDateOnly } from '../../../../lib/date-only';
import { Map, MapMarker, MapPopup, MapTileLayer, MapZoomControl } from '../../../../components/ui/map';

const DEFAULT_CENTER: [number, number] = [10.42, -75.51];
const DEFAULT_ZOOM = 8;

type PickupRequestsMapProps = {
    requests: WasteRequest[];
    frequencyName: (id: string | null) => string;
};

export function PickupRequestsMap({ requests, frequencyName }: PickupRequestsMapProps) {
    return (
        <div className="h-[60svh] lg:h-[calc(100dvh_-_270px)] lg:min-h-96">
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
                                        Inicio: {formatDateOnly(wr.pickupStartDate)}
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
