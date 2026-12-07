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

export const updateOrganizationWeighingSchema = z.object({
    enabled: z.boolean().optional(),
    scaleAgent: scaleAgentSettingsSchema.optional(),
    ticketHeader: ticketHeaderSettingsSchema.optional(),
});
export type UpdateOrganizationWeighing = z.infer<typeof updateOrganizationWeighingSchema>;
