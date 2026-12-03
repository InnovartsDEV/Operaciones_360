const BOGOTA_TIME_ZONE = 'America/Bogota';
const BOGOTA_OFFSET_MINUTES = 300;

export function formatDate(value: string | number | Date, options: Intl.DateTimeFormatOptions = {}): string {
    return new Date(value).toLocaleDateString('es-CO', { ...options, timeZone: BOGOTA_TIME_ZONE });
}

export function formatTime(value: string | number | Date, options: Intl.DateTimeFormatOptions = {}): string {
    return new Date(value).toLocaleTimeString('es-CO', { ...options, timeZone: BOGOTA_TIME_ZONE });
}

export function formatDateTime(value: string | number | Date, options: Intl.DateTimeFormatOptions = {}): string {
    return new Date(value).toLocaleString('es-CO', { ...options, timeZone: BOGOTA_TIME_ZONE });
}

export function toBogotaWallClock(date: Date): Date {
    return new Date(date.getTime() + (date.getTimezoneOffset() - BOGOTA_OFFSET_MINUTES) * 60_000);
}

export function bogotaNow(): Date {
    return toBogotaWallClock(new Date());
}

export function fromBogotaInput(value: string): Date {
    return new Date(`${value}-05:00`);
}
