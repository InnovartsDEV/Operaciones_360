import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { useMap, useMapEvents } from 'react-leaflet';
import type L from 'leaflet';
import { Loader2, MapPinIcon } from 'lucide-react';
import { Map, MapMarker, MapTileLayer, MapZoomControl } from '../../../../../components/ui/map';
import { reverseGeocode, toLocationGuess, type PickupLocationGuess } from './pickup-geocoding';

export type { PickupLocationGuess } from './pickup-geocoding';

const DEFAULT_CENTER: [number, number] = [4.5709, -74.2973];
const DEFAULT_ZOOM = 5;
const SELECTED_ZOOM = 16;
const REVERSE_DEBOUNCE_MS = 600;

type PickupLocationMapProps = {
    lat: number | null;
    lng: number | null;
    onChange: (value: { lat: number; lng: number }) => void;
    onAddressGuess?: (guess: PickupLocationGuess) => void;
};

function RecenterOnChange({ lat, lng }: { lat: number; lng: number }) {
    const map = useMap();
    useEffect(() => {
        map.setView([lat, lng], Math.max(map.getZoom(), SELECTED_ZOOM));
    }, [map, lat, lng]);
    return null;
}

function MapClickHandler({ onPick }: { onPick: (value: { lat: number; lng: number }) => void }) {
    useMapEvents({
        click(event) {
            onPick({ lat: event.latlng.lat, lng: event.latlng.lng });
        },
    });
    return null;
}

function DraggableLocationMarker({
    lat,
    lng,
    onPick,
}: {
    lat: number;
    lng: number;
    onPick: (value: { lat: number; lng: number }) => void;
}) {
    const markerRef = useRef<L.Marker>(null);
    const eventHandlers = useMemo(
        () => ({
            dragend() {
                const marker = markerRef.current;
                if (marker) {
                    const position = marker.getLatLng();
                    onPick({ lat: position.lat, lng: position.lng });
                }
            },
        }),
        [onPick],
    );

    return (
        <MapMarker
            position={[lat, lng]}
            draggable
            icon={<MapPinIcon className="size-8 fill-primary/20 text-primary" />}
            eventHandlers={eventHandlers}
            ref={markerRef}
        />
    );
}

export const PickupLocationMap = memo(function PickupLocationMap({
    lat,
    lng,
    onChange,
    onAddressGuess,
}: PickupLocationMapProps) {
    const [isReverseGeocoding, setIsReverseGeocoding] = useState(false);
    const reverseController = useRef<AbortController | null>(null);
    const reverseTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
    const onChangeRef = useRef(onChange);
    const onAddressGuessRef = useRef(onAddressGuess);
    useEffect(() => {
        onChangeRef.current = onChange;
        onAddressGuessRef.current = onAddressGuess;
    }, [onChange, onAddressGuess]);

    useEffect(
        () => () => {
            if (reverseTimeout.current) clearTimeout(reverseTimeout.current);
            reverseController.current?.abort();
        },
        [],
    );

    const pickLocation = useMemo(
        () => (value: { lat: number; lng: number }) => {
            onChangeRef.current(value);
            if (reverseTimeout.current) clearTimeout(reverseTimeout.current);
            reverseController.current?.abort();
            reverseTimeout.current = setTimeout(() => {
                const controller = new AbortController();
                reverseController.current = controller;
                setIsReverseGeocoding(true);
                reverseGeocode(value.lat, value.lng, controller.signal)
                    .then((result) => onAddressGuessRef.current?.(toLocationGuess(result)))
                    .catch(() => {})
                    .finally(() => setIsReverseGeocoding(false));
            }, REVERSE_DEBOUNCE_MS);
        },
        [],
    );

    const center: [number, number] = lat !== null && lng !== null ? [lat, lng] : DEFAULT_CENTER;

    return (
        <div className="flex flex-col gap-2">
            <div className="h-64">
                <Map
                    center={center}
                    zoom={lat !== null ? SELECTED_ZOOM : DEFAULT_ZOOM}
                    scrollWheelZoom
                    className="z-0! min-h-0! border border-border"
                >
                    <MapTileLayer />
                    <MapZoomControl />
                    <MapClickHandler onPick={pickLocation} />
                    {lat !== null && lng !== null && (
                        <>
                            <DraggableLocationMarker lat={lat} lng={lng} onPick={pickLocation} />
                            <RecenterOnChange lat={lat} lng={lng} />
                        </>
                    )}
                </Map>
            </div>
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                {isReverseGeocoding && <Loader2 className="size-3 animate-spin" />}
                {isReverseGeocoding
                    ? 'Buscando la dirección de esta ubicación…'
                    : lat === null
                      ? 'Haz clic en el mapa para marcar la ubicación.'
                      : 'La ubicación es aproximada: haz clic en el mapa o arrastra el pin para ajustarla.'}
            </p>
        </div>
    );
});
