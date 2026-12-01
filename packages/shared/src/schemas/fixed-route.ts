import { z } from 'zod';
import { crewMemberSchema } from './crew-member';
import { patchSchemaOf } from '../lib/patch-schema';

export const WEEKDAY_CODES = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'] as const;
export type WeekdayCode = (typeof WEEKDAY_CODES)[number];

export const fixedRouteStopSchema = z.object({
    clientId: z.string().min(1),
    address: z
        .string()
        .trim()
        .max(300, 'La dirección no puede superar 300 caracteres.')
        .nullish()
        .transform((value) => (value ? value : null)),
    lat: z.number().nullish(),
    lng: z.number().nullish(),
    wasteTypeIds: z
        .array(z.string().min(1))
        .min(1, 'Selecciona al menos un tipo de residuo por parada.')
        .refine((ids) => new Set(ids).size === ids.length, { message: 'Hay tipos de residuo duplicados.' }),
});
export type FixedRouteStopInput = z.infer<typeof fixedRouteStopSchema>;

const isoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Usa el formato AAAA-MM-DD');

function assertValidRange(
    data: { startDate?: string | null; endDate?: string | null },
    ctx: z.RefinementCtx,
) {
    if (data.startDate && data.endDate && data.endDate < data.startDate) {
        ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['endDate'],
            message: 'La fecha de fin no puede ser anterior a la de inicio.',
        });
    }
}

const fixedRouteFieldsSchema = z.object({
    vehicleId: z.string().min(1),
    driverId: z.string().min(1),
    disposalSiteId: z.string().nullish(),
    zoneId: z.string().nullish(),
    name: z.string().nullish(),
    weekdays: z.array(z.enum(WEEKDAY_CODES)).min(1),
    startDate: isoDateSchema.nullish(),
    endDate: isoDateSchema.nullish(),
    stops: z.array(fixedRouteStopSchema).min(1),
    crew: z.array(crewMemberSchema).default([]),
});

export const createFixedRouteSchema = fixedRouteFieldsSchema.superRefine(assertValidRange);
export type CreateFixedRoute = z.infer<typeof createFixedRouteSchema>;

export const updateFixedRouteSchema = patchSchemaOf(fixedRouteFieldsSchema).superRefine(assertValidRange);
export type UpdateFixedRoute = z.infer<typeof updateFixedRouteSchema>;

export const setFixedRouteActiveSchema = z.object({ isActive: z.boolean() });
export type SetFixedRouteActive = z.infer<typeof setFixedRouteActiveSchema>;

export const excludeServiceSchema = z.object({
    fixedRouteStopId: z.string().min(1),
    date: z.string().min(1),
    reason: z.string().nullish(),
});
export type ExcludeService = z.infer<typeof excludeServiceSchema>;

export const reassignVehicleSchema = z.object({
    serviceId: z.string().min(1, 'Selecciona el servicio.'),
    toVehicleId: z.string().min(1, 'Selecciona el vehículo.'),
    driverId: z.string().min(1, 'Selecciona el conductor.'),
    reason: z.string().min(1, 'Indica el motivo del cambio de vehículo.'),
});
export type ReassignVehicle = z.infer<typeof reassignVehicleSchema>;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const fixedRoutesQuerySchema = z.object({
    vehicleId: z.string().regex(UUID_PATTERN, 'Vehículo no válido.').optional(),
    weekday: z.enum(WEEKDAY_CODES).optional(),
    driverId: z.string().regex(UUID_PATTERN, 'Conductor no válido.').optional(),
    search: z.string().trim().max(100, 'La búsqueda no puede superar 100 caracteres.').optional(),
});
export type FixedRoutesQuery = z.infer<typeof fixedRoutesQuerySchema>;
