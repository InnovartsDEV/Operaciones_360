import { z } from 'zod';

export const vehicleAvailabilityQuerySchema = z.object({
    date: z.string().min(1),
    pickupTime: z.string().optional(),
    durationMinutes: z.coerce.number().int().positive().optional(),
    estimatedLoad: z.coerce.number().nonnegative().default(0),
});
export type VehicleAvailabilityQuery = z.infer<typeof vehicleAvailabilityQuerySchema>;

export const createScheduledServiceSchema = z.object({
    vehicleId: z.string().min(1),
    clientId: z.string().min(1).optional(),
    serviceDate: z.string().min(1),
    pickupTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Hora inválida (HH:mm).'),
    durationMinutes: z.number().int().min(15).max(480),
    driverName: z.string().trim().min(1).optional(),
    label: z.string().trim().max(200).optional(),
    estimatedLoad: z.number().nonnegative().default(0),
    notificationEmail: z.string().email().optional(),
});
export type CreateScheduledService = z.infer<typeof createScheduledServiceSchema>;

export const updateScheduledServiceStatusSchema = z.object({
    status: z.enum(['PROGRAMADO', 'EJECUTADO', 'CANCELADO']),
});
export type UpdateScheduledServiceStatus = z.infer<typeof updateScheduledServiceStatusSchema>;
