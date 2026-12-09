type OsrmGeometry = { routes?: { geometry?: { coordinates?: [number, number][] } }[] };

const MAX_OSRM_POINTS = 25;

export async function fetchRoadRoute(
    points: { lat: number; lng: number }[],
): Promise<[number, number][] | null> {
    if (points.length > MAX_OSRM_POINTS) return null;
    const path = points.map((p) => `${p.lng},${p.lat}`).join(';');
    const response = await fetch(
        `https://router.project-osrm.org/route/v1/driving/${path}?overview=full&geometries=geojson`,
    );
    if (!response.ok) throw new Error('osrm_failed');
    const data = (await response.json()) as OsrmGeometry;
    const geometry = data.routes?.[0]?.geometry?.coordinates;
    if (!geometry) throw new Error('no_geometry');
    return geometry.map(([lng, lat]) => [lat, lng]);
}
