const NOMINATIM_URL = 'https://nominatim.openstreetmap.org';

type NominatimAddress = {
    road?: string;
    house_number?: string;
    city?: string;
    town?: string;
    village?: string;
    municipality?: string;
    state?: string;
};

export type NominatimResult = {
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

export function formatStreetAddress(
    address: NominatimAddress | undefined,
    fallback: string,
): string {
    if (address?.road) {
        return address.house_number ? `${address.road} ${address.house_number}` : address.road;
    }
    return fallback;
}

export function toLocationGuess(result: NominatimResult): PickupLocationGuess {
    return {
        department: result.address?.state,
        city:
            result.address?.city ??
            result.address?.town ??
            result.address?.village ??
            result.address?.municipality,
        address: formatStreetAddress(result.address, result.display_name),
    };
}

export async function searchAddresses(
    query: string,
    signal: AbortSignal,
): Promise<NominatimResult[]> {
    const params = new URLSearchParams({
        format: 'json',
        countrycodes: 'co',
        addressdetails: '1',
        limit: '5',
        q: query,
    });
    const response = await fetch(`${NOMINATIM_URL}/search?${params.toString()}`, { signal });
    if (!response.ok) throw new Error('search_failed');
    return (await response.json()) as NominatimResult[];
}

export async function reverseGeocode(
    lat: number,
    lng: number,
    signal: AbortSignal,
): Promise<NominatimResult> {
    const params = new URLSearchParams({
        lat: String(lat),
        lon: String(lng),
        format: 'json',
        addressdetails: '1',
    });
    const response = await fetch(`${NOMINATIM_URL}/reverse?${params.toString()}`, { signal });
    if (!response.ok) throw new Error('reverse_geocode_failed');
    return (await response.json()) as NominatimResult;
}
