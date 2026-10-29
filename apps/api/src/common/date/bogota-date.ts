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
  const [year, month, day] = BOGOTA_DATE_FORMATTER.format(date)
    .split('-')
    .map(Number);
  return { year, month, day };
}

export function bogotaTodayDate(now: Date = new Date()): Date {
  const { year, month, day } = getBogotaDateParts(now);
  return new Date(Date.UTC(year, month - 1, day));
}

const DAY_MS = 24 * 60 * 60 * 1000;

export function bogotaDayStart(isoDate: string): Date {
  return new Date(`${isoDate.slice(0, 10)}T00:00:00.000-05:00`);
}

export function bogotaNextDayStart(isoDate: string): Date {
  return new Date(bogotaDayStart(isoDate).getTime() + DAY_MS);
}
