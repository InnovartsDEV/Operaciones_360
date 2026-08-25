// Tailwind's content scanner needs each arbitrary-value class to appear as a
// literal string in source (dynamic template interpolation is invisible to
// it), so the stroke classes are spelled out per palette entry instead of
// built from the hex value at runtime.
const ROUTE_PALETTE = [
    { hex: '#f97316', strokeClass: 'stroke-[#f97316]' },
    { hex: '#3b82f6', strokeClass: 'stroke-[#3b82f6]' },
    { hex: '#22c55e', strokeClass: 'stroke-[#22c55e]' },
    { hex: '#a855f7', strokeClass: 'stroke-[#a855f7]' },
    { hex: '#ef4444', strokeClass: 'stroke-[#ef4444]' },
    { hex: '#06b6d4', strokeClass: 'stroke-[#06b6d4]' },
    { hex: '#eab308', strokeClass: 'stroke-[#eab308]' },
    { hex: '#ec4899', strokeClass: 'stroke-[#ec4899]' },
    { hex: '#84cc16', strokeClass: 'stroke-[#84cc16]' },
    { hex: '#6366f1', strokeClass: 'stroke-[#6366f1]' },
];

export const ROUTE_COLORS = ROUTE_PALETTE.map((c) => c.hex);

export function routeColor(index: number) {
    return ROUTE_PALETTE[index % ROUTE_PALETTE.length].hex;
}

export function routeStrokeClass(index: number) {
    return ROUTE_PALETTE[index % ROUTE_PALETTE.length].strokeClass;
}
