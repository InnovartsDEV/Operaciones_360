export type Area = {
    id: string;
    organizationId: string;
    code: string;
    name: string;
    description: string | null;
    parentId: string | null;
    active: boolean;
    deletedAt: string | null;
    createdAt: string;
    updatedAt: string;
};
