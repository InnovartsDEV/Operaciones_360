import { z } from 'zod';

export const listEmailLogsSchema = z.object({
    clientId: z.string().min(1).optional(),
    template: z.string().min(1).optional(),
    status: z.enum(['QUEUED', 'SENT', 'FAILED']).optional(),
    dateFrom: z.string().min(1).optional(),
    dateTo: z.string().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
    offset: z.coerce.number().int().min(0).optional(),
});
export type ListEmailLogs = z.infer<typeof listEmailLogsSchema>;
