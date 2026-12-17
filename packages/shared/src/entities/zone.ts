export type Zone = {
    id: string;
    organizationId: string;
    name: string;
    parentId: string | null;
    active: boolean;
    deletedAt: string | null;
    createdAt: string;
    updatedAt: string;
};
