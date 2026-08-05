export type Client = {
    id: string;
    organizationId: string;
    code: string;
    name: string;
    creditStatus: string;
    active: boolean;
    deletedAt: string | null;
    createdAt: string;
    updatedAt: string;
};
