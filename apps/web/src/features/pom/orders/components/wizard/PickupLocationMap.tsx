import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { useMap } from 'react-leaflet';
import type L from 'leaflet';
import { Loader2, MapPin, MapPinIcon, Search } from 'lucide-react';
import { Input } from '../../../../../components/ui/input';
import { Map, MapMarker, MapTileLayer, MapZoomControl } from '../../../../../components/ui/map';

const DEFAULT_CENTER: [number, number] = [4.5709, -74.2973];
const DEFAULT_ZOOM = 5;
const SELECTED_ZOOM = 16;
const SEARCH_DEBOUNCE_MS = 1000;
const MIN_QUERY_LENGTH = 5;

type NominatimAddress = {
    road?: string;
    house_number?: string;
    neighbourhood?: string;
    suburb?: string;
    city?: string;
    town?: string;
    village?: string;
    municipality?: string;
    state?: string;
};

type NominatimResult = {
    display_name: string;
    lat: string;
    lon: string;
    address?: NominatimAddress;
};

export type PickupLocationGuess = {
    department?: string;
    city?: string;
    address?: string;
};

function formatStreetAddress(address: NominatimAddress | undefined, fallback: string): string {
    if (address?.road) {
        return address.house_number ? `${address.road} ${address.house_number}` : address.road;
    }
    return fallback;
}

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
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [lat, lng]);
    return null;
}

function DraggableLocationMarker({
    lat,
    lng,
    onChange,
}: {
    lat: number;
    lng: number;
    onChange: PickupLocationMapProps['onChange'];
}) {
    const markerRef = useRef<L.Marker>(null);
    const eventHandlers = useMemo(
        () => ({
            dragend() {
                const marker = markerRef.current;
                if (marker) {
                    const position = marker.getLatLng();
                    onChange({ lat: position.lat, lng: position.lng });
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

export const PickupLocationMap = memo(function PickupLocationMap({
    lat,
    lng,
    onChange,
    onAddressGuess,
}: PickupLocationMapProps) {
    const [query, setQuery] = useState('');
    const [results, setResults] = useState<NominatimResult[]>([]);
    const [isSearching, setIsSearching] = useState(false);
    const [searchError, setSearchError] = useState<string | null>(null);
    const [isReverseGeocoding, setIsReverseGeocoding] = useState(false);
    const skipNextReverseGeocode = useRef(false);
    const initialPosition = useRef(lat !== null && lng !== null ? `${lat},${lng}` : null);
    const onAddressGuessRef = useRef(onAddressGuess);
    useEffect(() => {
        onAddressGuessRef.current = onAddressGuess;
    }, [onAddressGuess]);

    useEffect(() => {
        if (lat === null || lng === null) return;
        if (initialPosition.current === `${lat},${lng}`) return;
        initialPosition.current = null;
        if (skipNextReverseGeocode.current) {
            skipNextReverseGeocode.current = false;
            return;
        }
        const controller = new AbortController();
        const timeout = setTimeout(() => {
            setIsReverseGeocoding(true);
            const params = new URLSearchParams({
                lat: String(lat),
                lon: String(lng),
                format: 'json',
                addressdetails: '1',
            });
            fetch(`https://nominatim.openstreetmap.org/reverse?${params.toString()}`, {
                signal: controller.signal,
            })
                .then((res) => {
                    if (!res.ok) throw new Error('reverse_geocode_failed');
                    return res.json() as Promise<NominatimResult>;
                })
                .then((result) => {
                    onAddressGuessRef.current?.({
                        department: result.address?.state,
                        city:
                            result.address?.city ??
                            result.address?.town ??
                            result.address?.village ??
                            result.address?.municipality,
                        address: formatStreetAddress(result.address, result.display_name),
                    });
                })
                .catch(() => {})
                .finally(() => setIsReverseGeocoding(false));
        }, SEARCH_DEBOUNCE_MS);
        return () => {
            clearTimeout(timeout);
            controller.abort();
        };
    }, [lat, lng]);

    useEffect(() => {
        if (query.trim().length < MIN_QUERY_LENGTH) {
            setResults([]);
            return;
        }
        const controller = new AbortController();
        const timeout = setTimeout(() => {
            setIsSearching(true);
            setSearchError(null);
            const params = new URLSearchParams({
                format: 'json',
                countrycodes: 'co',
                addressdetails: '1',
                limit: '5',
                q: query,
            });
            fetch(`https://nominatim.openstreetmap.org/search?${params.toString()}`, {
                signal: controller.signal,
            })
                .then((res) => {
                    if (!res.ok) throw new Error('search_failed');
                    return res.json() as Promise<NominatimResult[]>;
                })
                .then((data) => setResults(data))
                .catch((error) => {
                    if (error?.name === 'AbortError') return;
                    setSearchError(
                        'No se pudo buscar la dirección. Puedes ubicar el pin manualmente en el mapa.',
                    );
                })
                .finally(() => setIsSearching(false));
        }, SEARCH_DEBOUNCE_MS);
        return () => {
            clearTimeout(timeout);
            controller.abort();
        };
    }, [query]);

    function selectResult(result: NominatimResult) {
        const nextLat = Number(result.lat);
        const nextLng = Number(result.lon);
        skipNextReverseGeocode.current = true;
        onChange({ lat: nextLat, lng: nextLng });
        onAddressGuess?.({
            department: result.address?.state,
            city:
                result.address?.city ??
                result.address?.town ??
                result.address?.village ??
                result.address?.municipality,
            address: formatStreetAddress(result.address, result.display_name),
        });
        setResults([]);
        setQuery(result.display_name);
    }

    const center: [number, number] = lat !== null && lng !== null ? [lat, lng] : DEFAULT_CENTER;

    return (
        <div className="flex flex-col gap-2">
            <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                    className="pl-9"
                    placeholder="Busca la dirección para ubicarla en el mapa"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                />
                {isSearching && (
                    <Loader2 className="absolute right-3 top-1/2 size-4 -translate-y-1/2 animate-spin text-muted-foreground" />
                )}
            </div>
            {results.length > 0 && (
                <div className="flex flex-col overflow-hidden rounded-lg border border-border">
                    {results.map((result, index) => (
                        <button
                            key={`${result.lat}-${result.lon}-${index}`}
                            type="button"
                            onClick={() => selectResult(result)}
                            className="flex items-start gap-2 border-b border-border px-3 py-2 text-left text-sm last:border-b-0 hover:bg-muted"
                        >
                            <MapPin className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                            <span>{result.display_name}</span>
                        </button>
                    ))}
                </div>
            )}
            {searchError && <p className="text-sm text-destructive">{searchError}</p>}
            <div className="h-64">
                <Map
                    center={center}
                    zoom={lat !== null ? SELECTED_ZOOM : DEFAULT_ZOOM}
                    scrollWheelZoom
                    className="z-0! min-h-0! border border-border"
                >
                    <MapTileLayer />
                    <MapZoomControl />
                    {lat !== null && lng !== null && (
                        <>
                            <DraggableLocationMarker lat={lat} lng={lng} onChange={onChange} />
                            <RecenterOnChange lat={lat} lng={lng} />
                        </>
                    )}
                </Map>
            </div>
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                {isReverseGeocoding && <Loader2 className="size-3 animate-spin" />}
                {isReverseGeocoding
                    ? 'Buscando la dirección de esta ubicación…'
                    : 'La ubicación es aproximada — arrastra el pin para ajustarla con precisión.'}
            </p>
        </div>
    );
});
