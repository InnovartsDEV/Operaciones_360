import { z } from 'zod';

export const crewMemberSchema = z.object({
    name: z.string().min(1),
    documentNumber: z.string().min(1),
    role: z.string().trim().min(1).nullish(),
    email: z.email().nullish(),
});
export type CrewMemberDraft = z.infer<typeof crewMemberSchema>;
