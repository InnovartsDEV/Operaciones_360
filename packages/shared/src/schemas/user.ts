import { z } from 'zod';

export const banUserSchema = z.object({
    banReason: z.string().nullish(),
    banExpiresIn: z.number().int().positive().nullish(),
});
export type BanUser = z.infer<typeof banUserSchema>;

export const USER_LIST_MAX_PAGE_SIZE = 500;

export const listUsersSchema = z.object({
    search: z.string().trim().max(120).optional(),
    limit: z.coerce.number().int().min(1).max(USER_LIST_MAX_PAGE_SIZE).optional(),
    offset: z.coerce.number().int().min(0).optional(),
});
export type ListUsers = z.infer<typeof listUsersSchema>;
