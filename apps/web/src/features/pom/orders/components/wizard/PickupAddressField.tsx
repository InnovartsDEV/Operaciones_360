import { useEffect, useRef, useState } from 'react';
import { Loader2, LocateFixed, MapPin, Search } from 'lucide-react';
import { Button } from '../../../../../components/ui/button';
import { Input } from '../../../../../components/ui/input';
import {
    reverseGeocode,
    searchAddresses,
    toLocationGuess,
    type NominatimResult,
    type PickupLocationGuess,
} from './pickup-geocoding';

const SEARCH_DEBOUNCE_MS = 800;
const MIN_QUERY_LENGTH = 5;

type Feedback = { tone: 'info' | 'error'; text: string };

type PickupAddressFieldProps = {
    id: string;
    value: string;
    context: string;
    onValueChange: (value: string) => void;
    onLocationChange: (value: { lat: number; lng: number }) => void;
    onAddressGuess: (guess: PickupLocationGuess) => void;
};

function geolocationErrorMessage(error: GeolocationPositionError): string {
    if (error.code === error.PERMISSION_DENIED) {
        return 'No tenemos permiso para usar tu ubicación. Actívala en la configuración del navegador o escribe la dirección.';
    }
    if (error.code === error.TIMEOUT) {
        return 'Tardó demasiado en obtener tu ubicación. Inténtalo de nuevo o escribe la dirección.';
    }
    return 'No se pudo obtener tu ubicación. Inténtalo de nuevo o escribe la dirección.';
}

export function PickupAddressField({
    id,
    value,
    context,
    onValueChange,
    onLocationChange,
    onAddressGuess,
}: PickupAddressFieldProps) {
    const [searchTerm, setSearchTerm] = useState('');
    const [results, setResults] = useState<NominatimResult[]>([]);
    const [isOpen, setIsOpen] = useState(false);
    const [isSearching, setIsSearching] = useState(false);
    const [isLocating, setIsLocating] = useState(false);
    const [feedback, setFeedback] = useState<Feedback | null>(null);
    const reverseController = useRef<AbortController | null>(null);
    const visibleResults = searchTerm.trim().length < MIN_QUERY_LENGTH ? [] : results;

    useEffect(() => {
        if (searchTerm.trim().length < MIN_QUERY_LENGTH) return;
        const controller = new AbortController();
        const timeout = setTimeout(() => {
            setIsSearching(true);
            const query = context ? `${searchTerm.trim()}, ${context}` : searchTerm.trim();
            searchAddresses(query, controller.signal)
                .then((data) => {
                    setResults(data);
                    setFeedback(null);
                })
                .catch((error) => {
                    if (error?.name === 'AbortError') return;
                    setFeedback({
                        tone: 'error',
                        text: 'No se pudo buscar la dirección. Usa tu ubicación actual o márcala en el mapa.',
                    });
                })
                .finally(() => setIsSearching(false));
        }, SEARCH_DEBOUNCE_MS);
        return () => {
            clearTimeout(timeout);
            controller.abort();
        };
    }, [searchTerm, context]);

    useEffect(() => () => reverseController.current?.abort(), []);

    function handleInputChange(next: string) {
        onValueChange(next);
        setSearchTerm(next);
        setIsOpen(true);
    }

    function selectResult(result: NominatimResult) {
        const guess = toLocationGuess(result);
        const keepTypedText = !result.address?.house_number && value.trim().length > 0;
        onLocationChange({ lat: Number(result.lat), lng: Number(result.lon) });
        onAddressGuess({ ...guess, address: keepTypedText ? value.trim() : guess.address });
        setResults([]);
        setSearchTerm('');
        setIsOpen(false);
        setFeedback({
            tone: 'info',
            text: 'Ubicación marcada en el mapa. Arrastra el pin si necesitas ajustarla.',
        });
    }

    function locateMe() {
        if (!window.isSecureContext || !('geolocation' in navigator)) {
            setFeedback({
                tone: 'error',
                text: 'Tu navegador no permite usar la ubicación en esta página. Escribe la dirección o márcala en el mapa.',
            });
            return;
        }
        setFeedback(null);
        setIsLocating(true);
        navigator.geolocation.getCurrentPosition(
            (position) => {
                const { latitude, longitude, accuracy } = position.coords;
                onLocationChange({ lat: latitude, lng: longitude });
                setResults([]);
                setSearchTerm('');
                setIsOpen(false);
                setFeedback({
                    tone: 'info',
                    text: `Ubicación detectada (precisión aproximada de ${Math.round(accuracy)} m). Revisa la dirección y arrastra el pin si necesitas ajustarla.`,
                });
                reverseController.current?.abort();
                const controller = new AbortController();
                reverseController.current = controller;
                reverseGeocode(latitude, longitude, controller.signal)
                    .then((result) => onAddressGuess(toLocationGuess(result)))
                    .catch(() => {})
                    .finally(() => setIsLocating(false));
            },
            (error) => {
                setIsLocating(false);
                setFeedback({ tone: 'error', text: geolocationErrorMessage(error) });
            },
            { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
        );
    }

    return (
        <div className="flex flex-col gap-2">
            <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                    id={id}
                    required
                    autoComplete="off"
                    className="pl-9"
                    placeholder="Ej. Calle 12 #34-56"
                    value={value}
                    onChange={(e) => handleInputChange(e.target.value)}
                    onFocus={() => setIsOpen(true)}
                    onBlur={() => setIsOpen(false)}
                />
                {isSearching && (
                    <Loader2 className="absolute right-3 top-1/2 size-4 -translate-y-1/2 animate-spin text-muted-foreground" />
                )}
                {isOpen && visibleResults.length > 0 && (
                    <div className="absolute inset-x-0 top-full z-20 mt-1 flex flex-col overflow-hidden rounded-lg border border-border bg-popover shadow-md">
                        {visibleResults.map((result, index) => (
                            <button
                                key={`${result.lat}-${result.lon}-${index}`}
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => selectResult(result)}
                                className="flex items-start gap-2 border-b border-border px-3 py-2 text-left text-sm last:border-b-0 hover:bg-muted"
                            >
                                <MapPin className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                                <span>{result.display_name}</span>
                            </button>
                        ))}
                    </div>
                )}
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={locateMe}
                    disabled={isLocating}
                >
                    {isLocating ? <Loader2 className="animate-spin" /> : <LocateFixed />}
                    {isLocating ? 'Obteniendo ubicación…' : 'Usar mi ubicación actual'}
                </Button>
                <span className="text-xs text-muted-foreground">
                    O escribe la dirección y elige una sugerencia para marcarla en el mapa.
                </span>
            </div>
            {feedback && (
                <p
                    className={
                        feedback.tone === 'error'
                            ? 'text-sm text-destructive'
                            : 'text-xs text-muted-foreground'
                    }
                >
                    {feedback.text}
                </p>
            )}
        </div>
    );
}
