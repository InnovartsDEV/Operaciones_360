export type DisposalSiteWasteTypeLink = {
    id: string;
    wasteTypeId: string;
    wasteType: { id: string; code: string; name: string };
};

export type DisposalSite = {
    id: string;
    organizationId: string;
    code: string;
    name: string;
    address: string | null;
    schedule: string | null;
    capacity: number | null;
    lat: number | null;
    lng: number | null;
    active: boolean;
    deletedAt: string | null;
    createdAt: string;
    updatedAt: string;
    wasteTypes?: DisposalSiteWasteTypeLink[];
};
