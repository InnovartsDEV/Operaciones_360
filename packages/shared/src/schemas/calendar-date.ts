import { z } from 'zod';
import { SCHEDULED_SERVICE_INVALID_DATE_MESSAGE } from '../lib/scheduled-service-messages';

const CALENDAR_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function isCalendarDate(value: string): boolean {
    if (!CALENDAR_DATE_PATTERN.test(value)) return false;
    const date = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export const calendarDateSchema = z
    .string({ error: SCHEDULED_SERVICE_INVALID_DATE_MESSAGE })
    .refine(isCalendarDate, { message: SCHEDULED_SERVICE_INVALID_DATE_MESSAGE });
