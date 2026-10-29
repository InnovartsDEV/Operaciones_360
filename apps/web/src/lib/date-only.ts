const dateOnlyFormatter = new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium' });

const bogotaDateFormatter = new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone: 'America/Bogota',
});

export function todayInBogota(): string {
    return bogotaDateFormatter.format(new Date());
}

export function formatDateOnly(value: string): string {
    const [year, month, day] = value.slice(0, 10).split('-').map(Number);
    return dateOnlyFormatter.format(new Date(year, month - 1, day));
}
