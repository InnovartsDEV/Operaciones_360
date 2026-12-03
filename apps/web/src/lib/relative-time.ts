import { formatDate, toBogotaWallClock } from '@/lib/date-time';
const DAY_MS = 86_400_000;

function startOfDay(instant: Date) {
    const date = toBogotaWallClock(instant);
    return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function formatRelativeTime(value: string): string {
    const date = new Date(value);
    const diffMs = Date.now() - date.getTime();
    const minutes = Math.floor(diffMs / 60_000);
    if (minutes < 1) return 'ahora';
    if (minutes < 60) return `hace ${minutes} min`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `hace ${hours} h`;
    const days = Math.floor(hours / 24);
    if (days === 1) return 'ayer';
    if (days < 7) return `hace ${days} d`;
    return formatDate(date, { day: 'numeric', month: 'short' });
}

export function dateGroupLabel(value: string): string {
    const date = new Date(value);
    const diffDays = Math.round((startOfDay(new Date()).getTime() - startOfDay(date).getTime()) / DAY_MS);
    if (diffDays <= 0) return 'Hoy';
    if (diffDays === 1) return 'Ayer';
    if (diffDays < 7) return 'Esta semana';
    if (diffDays < 30) return 'Este mes';
    return formatDate(date, { month: 'long', year: 'numeric' });
}

export function groupByDate<T>(items: T[], getValue: (item: T) => string): { label: string; items: T[] }[] {
    const groups: { label: string; items: T[] }[] = [];
    for (const item of items) {
        const label = dateGroupLabel(getValue(item));;
        const current = groups[groups.length - 1];
        if (current?.label === label) current.items.push(item);
        else groups.push({ label, items: [item] });
    }
    return groups;
}
