import { z } from 'zod';
import { DISPOSAL_TRIP_STATUSES } from '../entities/disposal-trip';

export const DISPOSAL_TRIP_MAX_ENTRIES = 200;

const weightSchema = z
    .number({ error: 'Ingresa el peso en kilogramos.' })
    .positive('El peso debe ser mayor a cero.')
    .max(9_999_999_999, 'El peso ingresado no es válido.');

const observationsSchema = z.string().trim().max(1000).nullish();

export const disposalTripEntryInputSchema = z.object({
    scheduledServiceId: z.uuid('Servicio no válido.'),
    wasteTypeId: z.string().min(1, 'Selecciona el residuo.'),
    clientId: z.string().min(1).nullish(),
    generatorId: z.string().min(1, 'Selecciona el generador.'),
    treatmentId: z.string().min(1, 'Selecciona el tratamiento.'),
    manifestNumber: z.string().trim().max(100).nullish(),
    declaredKg: z
        .number({ error: 'Ingresa los kg declarados.' })
        .positive('Los kg declarados deben ser mayores a cero.')
        .max(999_999_999.99)
        .nullish(),
});
export type DisposalTripEntryInput = z.infer<typeof disposalTripEntryInputSchema>;

export const registerEntrySchema = z
    .object({
        scaleId: z.uuid('Selecciona una báscula válida.'),
        weight: weightSchema,
        observations: observationsSchema,
        confirmOverCapacity: z.boolean().optional(),
        entries: z
            .array(disposalTripEntryInputSchema)
            .min(1, 'Registra al menos un residuo.')
            .max(DISPOSAL_TRIP_MAX_ENTRIES),
    })
    .superRefine((data, ctx) => {
        const seen = new Set<string>();
        data.entries.forEach((entry, index) => {
            const key = `${entry.scheduledServiceId}:${entry.wasteTypeId}`;
            if (seen.has(key)) {
                ctx.addIssue({
                    code: 'custom',
                    path: ['entries', index, 'wasteTypeId'],
                    message: 'El residuo ya fue registrado para este servicio.',
                });
            }
            seen.add(key);
        });
    });
export type RegisterEntry = z.infer<typeof registerEntrySchema>;

export const registerExitSchema = z.object({
    scaleId: z.uuid('Selecciona una báscula válida.'),
    weight: weightSchema,
    exitAt: z.iso.datetime({ offset: true, error: 'La fecha y hora de salida no es válida.' }).nullish(),
    observations: observationsSchema,
    confirmOverCapacity: z.boolean().optional(),
});
export type RegisterExit = z.infer<typeof registerExitSchema>;

export const allocationAdjustmentEntrySchema = z.object({
    entryId: z.uuid('Residuo no válido.'),
    allocatedKg: z
        .number({ error: 'Ingresa los kg asignados.' })
        .positive('Los kg asignados deben ser mayores a cero.')
        .max(9_999_999_999),
});

export const adjustAllocationSchema = z
    .object({
        reason: z
            .string()
            .trim()
            .min(5, 'Explica el motivo del ajuste (mínimo 5 caracteres).')
            .max(500, 'El motivo no puede superar 500 caracteres.'),
        entries: z
            .array(allocationAdjustmentEntrySchema)
            .min(1, 'Indica los kg asignados de los residuos.')
            .max(DISPOSAL_TRIP_MAX_ENTRIES),
    })
    .superRefine((data, ctx) => {
        const seen = new Set<string>();
        data.entries.forEach((entry, index) => {
            if (seen.has(entry.entryId)) {
                ctx.addIssue({
                    code: 'custom',
                    path: ['entries', index, 'entryId'],
                    message: 'El residuo aparece más de una vez.',
                });
            }
            seen.add(entry.entryId);
        });
    });
export type AdjustAllocation = z.infer<typeof adjustAllocationSchema>;

export const disposalTripListQuerySchema = z.object({
    status: z.enum(DISPOSAL_TRIP_STATUSES).optional(),
    plate: z.string().trim().max(20).optional(),
    date: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/, 'Usa el formato AAAA-MM-DD')
        .optional(),
});
export type DisposalTripListQuery = z.infer<typeof disposalTripListQuerySchema>;

export const plateLookupQuerySchema = z.object({
    plate: z.string().trim().min(1, 'Indica la placa.').max(20),
});
export type PlateLookupQuery = z.infer<typeof plateLookupQuerySchema>;

export const DISPOSAL_TRIP_TICKET_STAGES = ['entry', 'exit'] as const;
export type DisposalTripTicketStage = (typeof DISPOSAL_TRIP_TICKET_STAGES)[number];

export const disposalTripTicketQuerySchema = z.object({
    stage: z.enum(DISPOSAL_TRIP_TICKET_STAGES),
});
export type DisposalTripTicketQuery = z.infer<typeof disposalTripTicketQuerySchema>;

const EXPORT_MAX_RANGE_DAYS = 366;
const MS_PER_DAY = 86_400_000;

const parseIsoDateUtc = (value: string): number => {
    const [year = 0, month = 0, day = 0] = value.split('-').map(Number);
    const time = Date.UTC(year, month - 1, day);
    const parsed = new Date(time);
    if (
        parsed.getUTCFullYear() !== year ||
        parsed.getUTCMonth() !== month - 1 ||
        parsed.getUTCDate() !== day
    ) {
        return Number.NaN;
    }
    return time;
};

export const disposalTripExportQuerySchema = z
    .object({
        from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Usa el formato AAAA-MM-DD'),
        to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Usa el formato AAAA-MM-DD'),
    })
    .superRefine((value, ctx) => {
        const from = parseIsoDateUtc(value.from);
        const to = parseIsoDateUtc(value.to);
        if (Number.isNaN(from)) {
            ctx.addIssue({ code: 'custom', path: ['from'], message: 'Fecha inválida' });
        }
        if (Number.isNaN(to)) {
            ctx.addIssue({ code: 'custom', path: ['to'], message: 'Fecha inválida' });
        }
        if (Number.isNaN(from) || Number.isNaN(to)) return;
        if (from > to) {
            ctx.addIssue({
                code: 'custom',
                path: ['from'],
                message: 'La fecha "Desde" no puede ser posterior a "Hasta"',
            });
            return;
        }
        const days = Math.round((to - from) / MS_PER_DAY) + 1;
        if (days > EXPORT_MAX_RANGE_DAYS) {
            ctx.addIssue({
                code: 'custom',
                path: ['to'],
                message: 'El rango no puede superar 366 días',
            });
        }
    });
export type DisposalTripExportQuery = z.infer<typeof disposalTripExportQuerySchema>;
