import { z } from 'zod';

export const transportationCompanyDocumentTypes = ['NIT', 'CC', 'CE', 'PASAPORTE'] as const;
export type TransportationCompanyDocumentType = (typeof transportationCompanyDocumentTypes)[number];

export const transportationCompanyPhoneTypes = ['FIJO', 'CELULAR'] as const;
export type TransportationCompanyPhoneType = (typeof transportationCompanyPhoneTypes)[number];

export const transportationCompanyEmailTypes = ['PRINCIPAL', 'FACTURACION', 'OTRO'] as const;
export type TransportationCompanyEmailType = (typeof transportationCompanyEmailTypes)[number];

const documentNumberPatterns: Record<TransportationCompanyDocumentType, RegExp> = {
    NIT: /^\d{9,10}(-\d)?$/,
    CC: /^\d{6,10}$/,
    CE: /^\d{7}$/,
    PASAPORTE: /^[A-Za-z]{2}\d{7}$/,
};

export function isValidTransportationCompanyDocumentNumber(
    typeDocument: TransportationCompanyDocumentType,
    numberDocument: string,
): boolean {
    return documentNumberPatterns[typeDocument].test(numberDocument);
}

export const transportationCompanyPhoneSchema = z.object({
    type: z.enum(transportationCompanyPhoneTypes, { message: 'Selecciona un tipo de teléfono' }),
    countryCode: z.string().min(1, 'El indicativo es obligatorio'),
    phone: z
        .string()
        .min(4, 'El teléfono debe tener al menos 4 dígitos')
        .max(15, 'El teléfono es demasiado largo')
        .regex(/^\d+$/, 'El teléfono solo puede contener números'),
});
export type TransportationCompanyPhoneInput = z.infer<typeof transportationCompanyPhoneSchema>;

export const transportationCompanyEmailSchema = z.object({
    type: z.enum(transportationCompanyEmailTypes, { message: 'Selecciona un tipo de correo' }),
    email: z.string().min(1, 'El correo es obligatorio').email('Correo electrónico inválido'),
});
export type TransportationCompanyEmailInput = z.infer<typeof transportationCompanyEmailSchema>;

const requiredText = (label: string) => z.string().min(1, `${label} es obligatorio`);

const transportationCompanyBaseSchema = z.object({
    name: requiredText('El nombre'),
    typeDocument: z.enum(transportationCompanyDocumentTypes, { message: 'Selecciona un tipo de documento' }),
    numberDocument: requiredText('El número de identificación'),
    country: requiredText('El país'),
    deparment: requiredText('El departamento'),
    city: requiredText('La ciudad'),
    address: requiredText('La dirección'),
    isOwnFleet: z.boolean().optional(),
    phones: z.array(transportationCompanyPhoneSchema).min(1, 'Agrega al menos un teléfono'),
    emails: z.array(transportationCompanyEmailSchema).min(1, 'Agrega al menos un correo'),
});

function refineDocumentNumber(
    data: { typeDocument?: TransportationCompanyDocumentType; numberDocument?: string },
    ctx: z.RefinementCtx,
) {
    if (
        data.typeDocument &&
        transportationCompanyDocumentTypes.includes(data.typeDocument) &&
        data.numberDocument &&
        !isValidTransportationCompanyDocumentNumber(data.typeDocument, data.numberDocument)
    ) {
        ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['numberDocument'],
            message: 'Número de identificación inválido para el tipo seleccionado',
        });
    }
}

export const createTransportationCompanySchema = transportationCompanyBaseSchema.superRefine(refineDocumentNumber);
export type CreateTransportationCompany = z.infer<typeof createTransportationCompanySchema>;

export const updateTransportationCompanySchema = transportationCompanyBaseSchema.partial().superRefine((data, ctx) => {
    if (data.typeDocument) refineDocumentNumber({ typeDocument: data.typeDocument, numberDocument: data.numberDocument }, ctx);
});
export type UpdateTransportationCompany = z.infer<typeof updateTransportationCompanySchema>;

export const setTransportationCompanyActiveSchema = z.object({ isActive: z.boolean() });
export type SetTransportationCompanyActive = z.infer<typeof setTransportationCompanyActiveSchema>;
