import { useEffect } from 'react';
import { useMap } from 'react-leaflet';
import { useLeaflet } from '../../../../components/ui/map';

export function FitPoints({ points }: { points: [number, number][] }) {
    const map = useMap();
    const { L } = useLeaflet();
    const key = points.map((p) => p.join(',')).join('|');

    useEffect(() => {
        if (!L || !key) return;
        const current = key.split('|').map((pair) => pair.split(',').map(Number) as [number, number]);
        const timeout = setTimeout(() => {
            map.invalidateSize();
            if (current.length === 1) {
                map.setView(current[0], 14);
                return;
            }
            map.fitBounds(L.latLngBounds(current), { padding: [32, 32] });
        }, 200);
        return () => clearTimeout(timeout);
    }, [L, map, key]);

    return null;
}
