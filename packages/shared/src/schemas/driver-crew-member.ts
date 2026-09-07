import { z } from 'zod';

export const createDriverCrewMemberSchema = z.object({
    name: z.string().min(1),
    documentNumber: z.string().min(1),
    role: z.string().trim().min(1).nullish(),
    email: z.email().nullish(),
    driverId: z.string().nullish(),
});
export type CreateDriverCrewMember = z.infer<typeof createDriverCrewMemberSchema>;

export const updateDriverCrewMemberSchema = createDriverCrewMemberSchema.partial();
export type UpdateDriverCrewMember = z.infer<typeof updateDriverCrewMemberSchema>;
