export type AuditLog = {
    id: string;
    action: string;
    entityType: string;
    entityId: string | null;
    organizationId: string | null;
    actorUserId: string | null;
    actorName?: string | null;
    actorEmail?: string | null;
    requestId: string | null;
    ipAddress: string | null;
    userAgent: string | null;
    metadata: Record<string, unknown> | null;
    createdAt: Date;
};
