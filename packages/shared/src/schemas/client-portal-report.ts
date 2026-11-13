import { z } from 'zod';
import { calendarDateSchema } from './calendar-date';

export const CLIENT_WEIGHING_REPORT_MAX_DAYS = 366;

export const clientWeighingReportQuerySchema = z
    .object({
        from: calendarDateSchema,
        to: calendarDateSchema,
    })
    .refine((query) => query.from <= query.to, {
        message: 'La fecha inicial no puede ser posterior a la final.',
        path: ['to'],
    })
    .refine(
        (query) =>
            (Date.parse(`${query.to}T00:00:00Z`) - Date.parse(`${query.from}T00:00:00Z`)) / 86_400_000 <
            CLIENT_WEIGHING_REPORT_MAX_DAYS,
        { message: 'El rango máximo es de un año.', path: ['from'] },
    );
export type ClientWeighingReportQuery = z.infer<typeof clientWeighingReportQuerySchema>;
