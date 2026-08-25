import { z } from 'zod';

export const createTransportationCompanySchema = z.object({
    name: z.string().min(1),
    email: z.string().email(),
    phone: z.string().nullish(),
    typeDocument: z.string().min(1),
    numberDocument: z.string().min(1),
    country: z.string().min(1),
    deparment: z.string().min(1),
    city: z.string().min(1),
    address: z.string().min(1),
});
export type CreateTransportationCompany = z.infer<typeof createTransportationCompanySchema>;

export const updateTransportationCompanySchema = createTransportationCompanySchema.partial();
export type UpdateTransportationCompany = z.infer<typeof updateTransportationCompanySchema>;

export const setTransportationCompanyActiveSchema = z.object({ isActive: z.boolean() });
export type SetTransportationCompanyActive = z.infer<typeof setTransportationCompanyActiveSchema>;
