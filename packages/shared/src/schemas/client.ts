import { z } from 'zod';

export const createClientSchema = z.object({
    code: z.string().min(1),
    name: z.string().min(1).max(150),
    document: z.string().min(1),
    documentNumber: z.string().min(1).nullable().optional(),
    isActive: z.boolean().default(true),
    isBusinessAgent: z.boolean().default(false),
    legalRepresentative: z.string().nullable().optional(),
    daysDelinquent: z.number().int().default(0),
    environmentalAuthorityNum: z.string().nullable().optional(),
    address: z.string().nullable().optional(),
    phone: z.string().nullable().optional(),
    contact: z.string().default(''),
    email: z.string().nullable().optional(),
    economicActivity: z.string().default(''),
    admissionDate: z.string().default(''),
    city: z.string().default(''),
    deparment: z.string().default(''),
    country: z.string().default(''),
    domiciliary: z.boolean().default(false),
    idAssignedMember: z.string().nullable().optional(),
    isShip: z.boolean().default(false),
    isRouteSheet: z.boolean().default(false),
    isCheckEnabled: z.boolean().nullable().default(true),
    tolerance: z.number().nullable().default(0),
    validationType: z.number().int().default(1),
    isHospital: z.boolean().default(false),
    creditStatus: z.string().min(1).default('AL_DIA'),
});
export type CreateClient = z.infer<typeof createClientSchema>;

export const updateClientSchema = createClientSchema.partial();
export type UpdateClient = z.infer<typeof updateClientSchema>;

export const setClientActiveSchema = z.object({ isActive: z.boolean() });
export type SetClientActive = z.infer<typeof setClientActiveSchema>;
