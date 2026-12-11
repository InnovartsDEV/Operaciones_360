import { z } from 'zod';
import { patchSchemaOf } from '../lib/patch-schema';

export const createClientSchema = z.object({
    code: z.string().min(1),
    name: z.string().min(1).max(150),
    document: z.string().min(1),
    documentNumber: z.string().min(1).nullable().optional(),
    isActive: z.boolean().default(true),
    isBusinessAgent: z.boolean().default(false),
    legalRepresentative: z.string().nullable().optional(),
    legalRepresentativeDocument: z.string().nullable().optional(),
    legalRepresentativeDocumentPlace: z.string().nullable().optional(),
    daysDelinquent: z.number().int().default(0),
    environmentalAuthorityNum: z.string().nullable().optional(),
    address: z.string().nullable().optional(),
    phone: z.string().nullable().optional(),
    contact: z.string().default(''),
    email: z.string().trim().toLowerCase().pipe(z.email('Correo inválido.')).nullable().optional(),
    billingEmail: z.string().trim().nullable().optional(),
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
    requiresExitWeighing: z.boolean().optional(),
    creditStatus: z.string().min(1).default('AL_DIA'),
});
export type CreateClient = z.infer<typeof createClientSchema>;

export const updateClientSchema = patchSchemaOf(createClientSchema);
export type UpdateClient = z.infer<typeof updateClientSchema>;

export const setClientActiveSchema = z.object({ isActive: z.boolean() });
export type SetClientActive = z.infer<typeof setClientActiveSchema>;

export const clientPortalRegisterSchema = z
    .object({
        name: z.string().trim().min(1, 'Ingresa la razón social o nombre.').max(150),
        documentNumber: z
            .string()
            .trim()
            .min(3, 'Ingresa el número de identificación.')
            .max(20)
            .regex(/^[0-9A-Za-z.\-\s]+$/, 'Número de identificación inválido.'),
        contact: z.string().trim().max(150).optional(),
        email: z.email('Correo inválido.').trim().toLowerCase(),
        phone: z.string().trim().min(7, 'Ingresa un teléfono válido.').max(20),
        address: z.string().trim().min(5, 'Ingresa la dirección.').max(200),
        password: z.string().min(8, 'La contraseña debe tener al menos 8 caracteres.').max(128),
        confirmPassword: z.string(),
    })
    .refine((data) => data.password === data.confirmPassword, {
        message: 'Las contraseñas no coinciden.',
        path: ['confirmPassword'],
    });
export type ClientPortalRegister = z.infer<typeof clientPortalRegisterSchema>;

export const overdueCarteraActionsSchema = z.object({
    allowed: z.boolean(),
    reason: z
        .string()
        .trim()
        .min(5, 'Indica el motivo (mínimo 5 caracteres).')
        .max(500, 'El motivo no puede superar 500 caracteres.'),
});
export type OverdueCarteraActions = z.infer<typeof overdueCarteraActionsSchema>;
