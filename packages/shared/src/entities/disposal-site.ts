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
    requiresUnloadConfirmation: boolean;
    deletedAt: string | null;
    createdAt: string;
    updatedAt: string;
};

export type DisposalSiteTreatmentLink = {
    id: string;
    wasteType: { id: string; code: string; name: string };
    treatment: { id: string; code: string; name: string };
};
