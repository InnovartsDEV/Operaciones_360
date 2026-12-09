const ACCENTS: Record<string, string> = {
    á: 'a', é: 'e', í: 'i', ó: 'o', ú: 'u', ü: 'u', ñ: 'n',
    Á: 'a', É: 'e', Í: 'i', Ó: 'o', Ú: 'u', Ü: 'u', Ñ: 'n',
};

function stripAccents(value: string): string {
    return value.replace(/[áéíóúüñÁÉÍÓÚÜÑ]/g, (ch) => ACCENTS[ch] ?? ch);
}

export function slugifyKey(label: string): string {
    const base = stripAccents(label)
        .replace(/[^a-zA-Z0-9\s]/g, '')
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .map((word, i) => (i === 0 ? word.toLowerCase() : word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()))
        .join('');

    if (!base) return 'campo';
    return /^[a-zA-Z]/.test(base) ? base : `campo${base}`;
}

export function uniqueKey(base: string, existing: Set<string>, currentKey?: string): string {
    if (base === currentKey) return base;
    if (!existing.has(base)) return base;
    let i = 2;
    while (existing.has(`${base}${i}`)) i++;
    return `${base}${i}`;
}
