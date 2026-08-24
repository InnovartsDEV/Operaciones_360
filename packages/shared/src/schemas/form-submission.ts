import { z } from 'zod';

export const submitFormSchema = z.object({
    data: z.record(z.string(), z.unknown()),
});
export type SubmitForm = z.infer<typeof submitFormSchema>;
