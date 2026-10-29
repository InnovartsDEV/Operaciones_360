import { z } from 'zod';

export const AXLE_CONFIGURATION_DUPLICATE_MESSAGE =
    'Ya existe una configuración de ejes con esta designación para este tipo de vehículo.';

const axleConfigurationBaseSchema = z.object({
    vehicleTypeId: z.uuid('Selecciona un tipo de vehículo válido.'),
    designacion: z.string().trim().min(1, 'La designación es obligatoria.'),
    numeroEjes: z.coerce.number().int('El número de ejes debe ser entero.').min(1, 'El número de ejes debe ser al menos 1.'),
    pesoMaximoKg: z.coerce.number().positive('El peso máximo debe ser mayor que 0.'),
    toleranciaPositivaPct: z.coerce
        .number()
        .min(0, 'La tolerancia debe estar entre 0 y 100.')
        .max(100, 'La tolerancia debe estar entre 0 y 100.'),
    active: z.boolean().default(true),
});

export const createAxleConfigurationSchema = axleConfigurationBaseSchema;
export type CreateAxleConfiguration = z.infer<typeof createAxleConfigurationSchema>;

export const updateAxleConfigurationSchema = axleConfigurationBaseSchema
    .extend({ active: z.boolean().optional() })
    .partial();
export type UpdateAxleConfiguration = z.infer<typeof updateAxleConfigurationSchema>;

export const setAxleConfigurationActiveSchema = z.object({ active: z.boolean() });
export type SetAxleConfigurationActive = z.infer<typeof setAxleConfigurationActiveSchema>;
