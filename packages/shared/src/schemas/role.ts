import { z } from 'zod';

export const setRoleActiveSchema = z.object({ active: z.boolean() });
export type SetRoleActive = z.infer<typeof setRoleActiveSchema>;
