import { z } from 'zod';

export const scaleAgentSettingsSchema = z.object({
    url: z
        .string()
        .trim()
        .max(500)
        .regex(/^wss?:\/\/\S+$/i, 'La URL del agente debe empezar por ws:// o wss://.')
        .nullable(),
    request: z.string().max(2000).nullable(),
    aesKey: z.string().trim().max(200).nullable().optional(),
    aesIv: z.string().trim().max(200).nullable().optional(),
});
export type UpdateScaleAgentSettings = z.infer<typeof scaleAgentSettingsSchema>;

const ticketHeaderText = z.string().trim().max(200).nullable().optional();

export const ticketHeaderSettingsSchema = z.object({
    legalName: ticketHeaderText,
    taxId: ticketHeaderText,
    facilityName: ticketHeaderText,
    address: ticketHeaderText,
    phone: ticketHeaderText,
});
export type UpdateTicketHeaderSettings = z.infer<typeof ticketHeaderSettingsSchema>;
export const scaleReaderModeSchema = z.enum(['agent', 'serial']);

export const scaleSerialSettingsSchema = z.object({
    baudRate: z.coerce
        .number()
        .int('La velocidad debe ser un número entero.')
        .min(300, 'La velocidad mínima es 300 baudios.')
        .max(921600, 'La velocidad máxima es 921600 baudios.'),
    dataBits: z.union([z.literal(7), z.literal(8)]),
    stopBits: z.union([z.literal(1), z.literal(2)]),
    parity: z.enum(['none', 'even', 'odd']),
    command: z.string().max(200).nullable(),
    stableReadings: z.coerce
        .number()
        .int('Las lecturas iguales deben ser un número entero.')
        .min(1, 'Mínimo 1 lectura.')
        .max(20, 'Máximo 20 lecturas.'),
});
export type UpdateScaleSerialSettings = z.infer<typeof scaleSerialSettingsSchema>;

export const updateOrganizationWeighingSchema = z.object({
    enabled: z.boolean().optional(),
    scaleReader: scaleReaderModeSchema.optional(),
    scaleAgent: scaleAgentSettingsSchema.optional(),
    ticketHeader: ticketHeaderSettingsSchema.optional(),
    scaleSerial: scaleSerialSettingsSchema.optional(),
});
export type UpdateOrganizationWeighing = z.infer<typeof updateOrganizationWeighingSchema>;
