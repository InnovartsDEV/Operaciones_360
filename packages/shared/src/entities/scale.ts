export type Scale = {
    id: string;
    organizationId: string;
    code: string;
    name: string;
    maxCapacity: number | null;
    disposalSiteId: string;
    active: boolean;
    deletedAt: string | null;
    createdAt: string;
    updatedAt: string;
};
