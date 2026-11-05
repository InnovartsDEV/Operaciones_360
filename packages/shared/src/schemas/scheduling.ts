import { z } from 'zod';
import { crewMemberSchema } from './crew-member';
import { calendarDateSchema } from './calendar-date';

export const vehicleAvailabilityQuerySchema = z.object({
    date: calendarDateSchema,
    pickupTime: z.string().optional(),
    estimatedLoad: z.coerce.number().nonnegative().default(0),
});
export type VehicleAvailabilityQuery = z.infer<typeof vehicleAvailabilityQuerySchema>;

export const scheduledServicePrioritySchema = z.enum(['BAJA', 'MEDIA', 'ALTA', 'URGENTE']);

const wasteTypeIdsSchema = z
    .array(z.string().min(1))
    .min(1, 'Selecciona al menos un tipo de residuo.')
    .refine((ids) => new Set(ids).size === ids.length, { message: 'Hay tipos de residuo duplicados.' });

export const clientWasteTypeOptionSchema = z.object({
    id: z.string(),
    code: z.string(),
    name: z.string(),
    hazardous: z.boolean(),
    ordinary: z.boolean(),
    disposalSiteIds: z.array(z.string()).optional(),
});
export type ClientWasteTypeOption = z.infer<typeof clientWasteTypeOptionSchema>;

export const createScheduledServiceSchema = z.object({
    vehicleId: z.string().min(1),
    clientId: z.string().min(1).optional(),
    serviceDate: calendarDateSchema,
    pickupTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Hora inválida (HH:mm).'),
    driverId: z.string().min(1).nullish(),
    driverName: z.string().trim().min(1).optional(),
    label: z.string().trim().max(200).optional(),
    estimatedLoad: z.number().nonnegative().default(0),
    notificationEmail: z.string().email().optional(),
    priority: scheduledServicePrioritySchema.default('MEDIA'),
    crew: z.array(crewMemberSchema).default([]),
    wasteTypeIds: wasteTypeIdsSchema,
});
export type CreateScheduledService = z.infer<typeof createScheduledServiceSchema>;

export const updateScheduledServiceSchema = z
    .object({
        serviceDate: calendarDateSchema,
        pickupTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Hora inválida (HH:mm).'),
        vehicleId: z.string().min(1),
        driverId: z.string().min(1).nullable(),
        driverName: z.string().trim().min(1).nullable(),
        clientId: z.string().min(1).nullable(),
        label: z.string().trim().max(200).nullable(),
        estimatedLoad: z.number().nonnegative(),
        notificationEmail: z.string().email().nullable(),
        crew: z.array(crewMemberSchema),
        wasteTypeIds: wasteTypeIdsSchema,
    })
    .partial()
    .refine((data) => Object.values(data).some((value) => value !== undefined), {
        message: 'Indica al menos un campo para actualizar.',
    });
export type UpdateScheduledService = z.infer<typeof updateScheduledServiceSchema>;

export const updateScheduledServiceStatusSchema = z.object({
    status: z.enum(['PROGRAMADO', 'EJECUTADO', 'CANCELADO']),
});
export type UpdateScheduledServiceStatus = z.infer<typeof updateScheduledServiceStatusSchema>;

export const updateScheduledServicePrioritySchema = z.object({
    priority: scheduledServicePrioritySchema,
});
export type UpdateScheduledServicePriority = z.infer<typeof updateScheduledServicePrioritySchema>;

export const scheduledServiceExecutionResultSchema = z.enum(['EJECUTADO', 'PARCIAL', 'NO_EJECUTADO']);

export const scheduledServiceDischargeSchema = z.object({
    wasteTypeId: z.string().min(1),
    quantity: z.number().positive(),
    measurementUnitId: z.string().min(1).optional(),
});
export type ScheduledServiceDischargeInput = z.infer<typeof scheduledServiceDischargeSchema>;

export const recordScheduledServiceResultSchema = z
    .object({
        executionResult: scheduledServiceExecutionResultSchema,
        servicesAttendedCount: z.number().int().min(0).default(0),
        discharges: z.array(scheduledServiceDischargeSchema).default([]),
    })
    .superRefine((data, ctx) => {
        if (data.executionResult === 'NO_EJECUTADO') {
            if (data.servicesAttendedCount !== 0) {
                ctx.addIssue({
                    code: z.ZodIssueCode.custom,
                    path: ['servicesAttendedCount'],
                    message: 'Si el servicio no fue ejecutado, los servicios atendidos deben ser 0.',
                });
            }
            if (data.discharges.length > 0) {
                ctx.addIssue({
                    code: z.ZodIssueCode.custom,
                    path: ['discharges'],
                    message: 'Si el servicio no fue ejecutado, no debe registrar descargas.',
                });
            }
        }
    });
export type RecordScheduledServiceResult = z.infer<typeof recordScheduledServiceResultSchema>;
