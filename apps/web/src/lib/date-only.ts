const dateOnlyFormatter = new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium' });

export function formatDateOnly(value: string): string {
    const [year, month, day] = value.slice(0, 10).split('-').map(Number);
    return dateOnlyFormatter.format(new Date(year, month - 1, day));
}
