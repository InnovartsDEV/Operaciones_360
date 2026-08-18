import { useEffect, useMemo, useRef } from 'react';
import { useMap, useMapEvents } from 'react-leaflet';
import type L from 'leaflet';
import { MapPinIcon } from 'lucide-react';
import { Map, MapMarker, MapTileLayer, MapZoomControl } from './ui/map';

const DEFAULT_CENTER: [number, number] = [4.5709, -74.2973];
const DEFAULT_ZOOM = 5;
const SELECTED_ZOOM = 15;

function RecenterOnChange({ lat, lng }: { lat: number; lng: number }) {
    const map = useMap();
    useEffect(() => {
        map.setView([lat, lng], Math.max(map.getZoom(), SELECTED_ZOOM));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [lat, lng]);
    return null;
}

function ClickToPlace({ onPlace }: { onPlace: (lat: number, lng: number) => void }) {
    useMapEvents({
        click(e) {
            onPlace(e.latlng.lat, e.latlng.lng);
        },
    });
    return null;
}

function DraggableMarker({
    lat,
    lng,
    onChange,
}: {
    lat: number;
    lng: number;
    onChange: (lat: number, lng: number) => void;
}) {
    const markerRef = useRef<L.Marker>(null);
    const eventHandlers = useMemo(
        () => ({
            dragend() {
                const marker = markerRef.current;
                if (marker) {
                    const position = marker.getLatLng();
                    onChange(position.lat, position.lng);
                }
            },
        }),
        [onChange],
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

export function LocationPinMap({
    lat,
    lng,
    onChange,
    className = 'h-48',
}: {
    lat: number | null;
    lng: number | null;
    onChange: (lat: number, lng: number) => void;
    className?: string;
}) {
    const center: [number, number] = lat !== null && lng !== null ? [lat, lng] : DEFAULT_CENTER;

    return (
        <div className={className}>
            <Map
                center={center}
                zoom={lat !== null ? SELECTED_ZOOM : DEFAULT_ZOOM}
                scrollWheelZoom
                className="z-0! min-h-0! border border-border"
            >
                <MapTileLayer />
                <MapZoomControl />
                <ClickToPlace onPlace={onChange} />
                {lat !== null && lng !== null && (
                    <>
                        <DraggableMarker lat={lat} lng={lng} onChange={onChange} />
                        <RecenterOnChange lat={lat} lng={lng} />
                    </>
                )}
            </Map>
        </div>
    );
}
