export type Zone = {
    id: string;
    organizationId: string;
    code: string;
    name: string;
    description: string | null;
    boundary: string | null;
    parentId: string | null;
    active: boolean;
    deletedAt: string | null;
    createdAt: string;
    updatedAt: string;
};
