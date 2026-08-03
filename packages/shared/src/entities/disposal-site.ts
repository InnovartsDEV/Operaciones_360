export type DisposalSite = {
    id: string;
    organizationId: string;
    code: string;
    name: string;
    address: string | null;
    schedule: string | null;
    capacity: number | null;
    active: boolean;
    deletedAt: string | null;
    createdAt: string;
    updatedAt: string;
};
