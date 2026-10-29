import { TICKET_TIME_ZONE } from '../ticket/ticket-format';

const formatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: TICKET_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

export interface ExportDateParts {
  date: string;
  time: string;
}

const EMPTY_PARTS: ExportDateParts = { date: '', time: '' };

export function formatExportDateParts(
  value: Date | null | undefined,
): ExportDateParts {
  if (!value || Number.isNaN(value.getTime())) return EMPTY_PARTS;
  const parts = Object.fromEntries(
    formatter.formatToParts(value).map((part) => [part.type, part.value]),
  );
  return {
    date: `${parts.day}/${parts.month}/${parts.year}`,
    time: `${parts.hour}:${parts.minute}:${parts.second}`,
  };
}
