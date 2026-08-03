import { z } from 'zod';

export const assignMemberAreaSchema = z.object({
    areaId: z.string().nullish(),
});
export type AssignMemberArea = z.infer<typeof assignMemberAreaSchema>;

export const searchUsersSchema = z.object({
    q: z.string().min(1).max(100),
});
export type SearchUsers = z.infer<typeof searchUsersSchema>;

export const createMemberSchema = z.object({
    userId: z.string().min(1),
    role: z.string().min(1),
});
export type CreateMember = z.infer<typeof createMemberSchema>;

export const createMemberAccountSchema = z.object({
    name: z.string().min(1).max(120),
    username: z.string().min(3).max(50),
    email: z.string().email(),
    role: z.string().min(1),
});
export type CreateMemberAccount = z.infer<typeof createMemberAccountSchema>;
