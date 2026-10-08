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
    generatorName: z.string().trim().min(1, 'Ingresa el generador.').max(200),
    generatorDocument: z.string().trim().max(50).nullish(),
    originId: z.string().min(1, 'Selecciona el origen.'),
    treatmentId: z.string().min(1, 'Selecciona el tratamiento.'),
    manifestNumber: z.string().trim().max(100).nullish(),
});
export type DisposalTripEntryInput = z.infer<typeof disposalTripEntryInputSchema>;

export const registerEntrySchema = z
    .object({
        scaleId: z.uuid('Selecciona una báscula válida.'),
        weight: weightSchema,
        observations: observationsSchema,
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
});
export type RegisterExit = z.infer<typeof registerExitSchema>;

export const disposalTripListQuerySchema = z.object({
    status: z.enum(DISPOSAL_TRIP_STATUSES).optional(),
    plate: z.string().trim().max(20).optional(),
    date: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/, 'Usa el formato AAAA-MM-DD')
        .optional(),
});
export type DisposalTripListQuery = z.infer<typeof disposalTripListQuerySchema>;

export const DISPOSAL_TRIP_TICKET_STAGES = ['entry', 'exit'] as const;
export type DisposalTripTicketStage = (typeof DISPOSAL_TRIP_TICKET_STAGES)[number];

export const disposalTripTicketQuerySchema = z.object({
    stage: z.enum(DISPOSAL_TRIP_TICKET_STAGES),
});
export type DisposalTripTicketQuery = z.infer<typeof disposalTripTicketQuerySchema>;
