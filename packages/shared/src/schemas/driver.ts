import { z } from 'zod';

export const driverDocumentTypes = ['CC', 'CE', 'TI', 'PASAPORTE'] as const;
export type DriverDocumentType = (typeof driverDocumentTypes)[number];

const driverDocumentNumberPatterns: Record<DriverDocumentType, RegExp> = {
    CC: /^\d{6,10}$/,
    CE: /^\d{7}$/,
    TI: /^\d{6,11}$/,
    PASAPORTE: /^[A-Za-z]{2}\d{7}$/,
};

export function isValidDriverDocumentNumber(
    typeDocument: DriverDocumentType,
    numberDocument: string,
): boolean {
    return driverDocumentNumberPatterns[typeDocument].test(numberDocument.trim());
}

const driverBaseSchema = z.object({
    name: z.string().min(1),
    email: z.string().email(),
    phone: z.string().nullish(),
    typeDocument: z.enum(driverDocumentTypes, { message: 'Selecciona un tipo de documento' }),
    numberDocument: z.string().min(1),
    companyId: z.string().nullish(),
});

function refineDriverDocumentNumber(
    data: { typeDocument?: DriverDocumentType; numberDocument?: string },
    ctx: z.RefinementCtx,
) {
    if (
        data.typeDocument &&
        driverDocumentTypes.includes(data.typeDocument) &&
        data.numberDocument &&
        !isValidDriverDocumentNumber(data.typeDocument, data.numberDocument)
    ) {
        ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['numberDocument'],
            message: 'Número de identificación inválido para el tipo seleccionado',
        });
    }
}

export const createDriverSchema = driverBaseSchema.superRefine(refineDriverDocumentNumber);
export type CreateDriver = z.infer<typeof createDriverSchema>;

export const updateDriverSchema = driverBaseSchema.partial().superRefine((data, ctx) => {
    if (data.typeDocument) refineDriverDocumentNumber(data, ctx);
});
export type UpdateDriver = z.infer<typeof updateDriverSchema>;

export const setDriverActiveSchema = z.object({ isActive: z.boolean() });
export type SetDriverActive = z.infer<typeof setDriverActiveSchema>;

export const setDriverPasswordSchema = z.object({
    password: z.string().min(8).max(128),
});
export type SetDriverPassword = z.infer<typeof setDriverPasswordSchema>;
