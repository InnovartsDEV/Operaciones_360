function parseHex(hex: string): { r: number; g: number; b: number } | null {
    const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
    if (!match) return null;
    const value = parseInt(match[1], 16);
    return { r: (value >> 16) & 255, g: (value >> 8) & 255, b: value & 255 };
}

function toHex(r: number, g: number, b: number) {
    return `#${[r, g, b].map((channel) => channel.toString(16).padStart(2, '0')).join('')}`;
}

function rgbToHsl(r: number, g: number, b: number) {
    const red = r / 255;
    const green = g / 255;
    const blue = b / 255;
    const max = Math.max(red, green, blue);
    const min = Math.min(red, green, blue);
    const lightness = (max + min) / 2;
    const delta = max - min;
    const saturation = delta === 0 ? 0 : delta / (1 - Math.abs(2 * lightness - 1));
    return { saturation, lightness };
}

export function readableTextColor(hex: string) {
    const rgb = parseHex(hex);
    if (!rgb) return 'var(--primary-foreground)';
    const channels = [rgb.r, rgb.g, rgb.b].map((channel) => {
        const value = channel / 255;
        return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    const luminance = 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
    return luminance > 0.5 ? '#111827' : '#ffffff';
}

function loadImage(src: string) {
    return new Promise<HTMLImageElement>((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error('No se pudo leer el logo.'));
        image.src = src;
    });
}

export async function extractLogoPalette(dataUrl: string, maxColors = 4): Promise<string[]> {
    const image = await loadImage(dataUrl);
    const size = 96;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) return [];

    context.clearRect(0, 0, size, size);
    context.drawImage(image, 0, 0, size, size);
    const { data } = context.getImageData(0, 0, size, size);

    const buckets = new Map<string, { r: number; g: number; b: number; count: number }>();
    for (let index = 0; index < data.length; index += 4) {
        if (data[index + 3] < 128) continue;
        const r = data[index];
        const g = data[index + 1];
        const b = data[index + 2];
        const { lightness } = rgbToHsl(r, g, b);
        if (lightness < 0.08 || lightness > 0.95) continue;
        const key = `${r >> 4},${g >> 4},${b >> 4}`;
        const bucket = buckets.get(key);
        if (bucket) {
            bucket.r += r;
            bucket.g += g;
            bucket.b += b;
            bucket.count += 1;
        } else {
            buckets.set(key, { r, g, b, count: 1 });
        }
    }

    const candidates = [...buckets.values()]
        .map((bucket) => {
            const r = Math.round(bucket.r / bucket.count);
            const g = Math.round(bucket.g / bucket.count);
            const b = Math.round(bucket.b / bucket.count);
            const { saturation, lightness } = rgbToHsl(r, g, b);
            return {
                hex: toHex(r, g, b),
                count: bucket.count,
                saturation,
                lightness,
                score: bucket.count * (0.4 + saturation) * (lightness > 0.15 ? 1 : 0.5),
            };
        })
        .sort((a, b) => b.score - a.score);

    const selected: { hex: string; r: number; g: number; b: number }[] = [];
    for (const candidate of candidates) {
        const rgb = parseHex(candidate.hex)!;
        const isDistinct = selected.every((color) => {
            const distance =
                (color.r - rgb.r) ** 2 + (color.g - rgb.g) ** 2 + (color.b - rgb.b) ** 2;
            return distance > 60 ** 2;
        });
        if (!isDistinct) continue;
        selected.push({ hex: candidate.hex, ...rgb });
        if (selected.length >= maxColors) break;
    }

    return selected.map((color) => color.hex);
}
