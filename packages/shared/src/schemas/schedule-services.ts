import { z } from 'zod';
import {
    SCHEDULE_SERVICE_PRIORITIES,
    SCHEDULE_SERVICE_STATUSES,
} from '../entities/schedule-services';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export const SCHEDULE_SERVICES_MAX_LIMIT = 500;
export const SCHEDULE_SERVICES_DEFAULT_LIMIT = 50;

const isoDate = z.string().regex(DATE_PATTERN, 'Usa el formato AAAA-MM-DD');

function csvOf<T extends string>(values: readonly T[], message: string) {
    return z
        .string()
        .transform((value) =>
            value
                .split(',')
                .map((item) => item.trim())
                .filter(Boolean),
        )
        .pipe(z.array(z.enum(values as [T, ...T[]], { error: message })));
}

function daysBetween(start: string, date: string): number {
    return Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86_400_000);
}

export const scheduleServicesQuerySchema = z
    .object({
        from: isoDate,
        end: isoDate.optional(),
        date: isoDate.optional(),
        vehicleId: z.string().regex(UUID_PATTERN, 'Vehículo no válido.').optional(),
        driverId: z.string().regex(UUID_PATTERN, 'Conductor no válido.').optional(),
        status: csvOf(SCHEDULE_SERVICE_STATUSES, 'Estado no válido.').optional(),
        priority: csvOf(SCHEDULE_SERVICE_PRIORITIES, 'Prioridad no válida.').optional(),
        source: z.enum(['FIXED_ROUTE', 'AD_HOC']).optional(),
        search: z.string().trim().max(100).optional(),
        overdue: z
            .enum(['true', 'false'])
            .transform((value) => value === 'true')
            .optional(),
        limit: z.coerce.number().int().min(1).max(SCHEDULE_SERVICES_MAX_LIMIT).default(SCHEDULE_SERVICES_DEFAULT_LIMIT),
        offset: z.coerce.number().int().min(0).default(0),
    })
    .refine((query) => !query.end || daysBetween(query.from, query.end) >= 0, {
        message: 'La fecha final debe ser igual o posterior a la inicial.',
        path: ['end'],
    })
    .refine(
        (query) =>
            !query.date ||
            (daysBetween(query.from, query.date) >= 0 &&
                daysBetween(query.from, query.date) <=
                    daysBetween(query.from, query.end ?? query.from)),
        {
            message: 'El día debe pertenecer al rango indicado.',
            path: ['date'],
        },
    );
export type ScheduleServicesQuery = z.infer<typeof scheduleServicesQuerySchema>;

export const scheduleWeekSummaryQuerySchema = z.object({ start: isoDate });
export type ScheduleWeekSummaryQuery = z.infer<typeof scheduleWeekSummaryQuerySchema>;
