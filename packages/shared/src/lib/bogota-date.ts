const BOGOTA_DATE_FORMATTER = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Bogota',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
});

export function getBogotaDateParts(date: Date): {
    year: number;
    month: number;
    day: number;
} {
    const [year = 0, month = 1, day = 1] = BOGOTA_DATE_FORMATTER.format(date)
        .split('-')
        .map(Number);
    return { year, month, day };
}
