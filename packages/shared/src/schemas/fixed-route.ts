import { z } from 'zod';

export const WEEKDAY_CODES = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'] as const;
export type WeekdayCode = (typeof WEEKDAY_CODES)[number];

export const fixedRouteStopSchema = z.object({
    clientId: z.string().min(1),
    lat: z.number().nullish(),
    lng: z.number().nullish(),
});
export type FixedRouteStopInput = z.infer<typeof fixedRouteStopSchema>;

export const createFixedRouteSchema = z.object({
    vehicleId: z.string().min(1),
    disposalSiteId: z.string().nullish(),
    name: z.string().nullish(),
    weekdays: z.array(z.enum(WEEKDAY_CODES)).min(1),
    stops: z.array(fixedRouteStopSchema).min(1),
});
export type CreateFixedRoute = z.infer<typeof createFixedRouteSchema>;

export const updateFixedRouteSchema = createFixedRouteSchema.partial();
export type UpdateFixedRoute = z.infer<typeof updateFixedRouteSchema>;

export const setFixedRouteActiveSchema = z.object({ isActive: z.boolean() });
export type SetFixedRouteActive = z.infer<typeof setFixedRouteActiveSchema>;

export const excludeServiceSchema = z.object({
    fixedRouteStopId: z.string().min(1),
    date: z.string().min(1),
    reason: z.string().nullish(),
});
export type ExcludeService = z.infer<typeof excludeServiceSchema>;
