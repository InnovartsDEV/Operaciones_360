export const TICKET_EMPTY_VALUE = '—';
export const TICKET_NO_DRIVER_VALUE = 'SIN NOMBRE';
export const TICKET_TIME_ZONE = 'America/Bogota';
export const TICKET_VERIFICATION_PATH = '/portal/pesajes';

export function buildTicketVerificationUrl(
  webUrl: string,
  tripId: string,
): string {
  return `${webUrl.replace(/\/+$/, '')}${TICKET_VERIFICATION_PATH}/${encodeURIComponent(tripId)}`;
}

const dateTimeFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: TICKET_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

function groupThousands(digits: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function formatDecimal(value: number): string {
  const [integer, decimals] = Math.abs(value).toFixed(2).split('.');
  const fraction = decimals === '00' ? '' : `,${decimals.replace(/0$/, '')}`;
  const sign = value < 0 ? '-' : '';
  return `${sign}${groupThousands(integer)}${fraction}`;
}

export function formatTicketNumber(value: number): string {
  return groupThousands(String(Math.trunc(value)));
}

export function formatTicketWeight(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return TICKET_EMPTY_VALUE;
  }
  return `${formatDecimal(value)} kg`;
}

export function formatTicketQuantity(
  value: number,
  unit: string | null,
): string {
  const text = formatDecimal(value);
  return unit ? `${text} ${unit}` : text;
}

export function formatTicketDateTime(value: Date | null | undefined): string {
  if (!value) return TICKET_EMPTY_VALUE;
  const parts = Object.fromEntries(
    dateTimeFormatter
      .formatToParts(value)
      .map((part) => [part.type, part.value]),
  );
  const hour24 = Number(parts.hour);
  const period = hour24 >= 12 ? 'p. m.' : 'a. m.';
  const hour12 = String(hour24 % 12 === 0 ? 12 : hour24 % 12).padStart(2, '0');
  return `${parts.day}/${parts.month}/${parts.year} ${hour12}:${parts.minute}:${parts.second} ${period}`;
}

export function joinDistinct(
  values: (string | null | undefined)[],
  fallback: string = TICKET_EMPTY_VALUE,
): string {
  const unique = [
    ...new Set(
      values
        .map((value) => value?.trim())
        .filter((value): value is string => !!value),
    ),
  ];
  return unique.length > 0 ? unique.join(', ') : fallback;
}
