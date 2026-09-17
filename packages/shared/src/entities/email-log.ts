export type EmailLogStatus = 'QUEUED' | 'SENT' | 'FAILED';

export type EmailLog = {
    id: string;
    organizationId: string | null;
    clientId: string | null;
    clientName?: string | null;
    to: string[];
    template: string;
    subject: string;
    status: EmailLogStatus;
    messageId: string | null;
    accepted: string[];
    rejected: string[];
    error: string | null;
    attempts: number;
    queuedAt: Date;
    sentAt: Date | null;
    metadata: Record<string, unknown> | null;
};
