export type Treatment = {
    id: string;
    organizationId: string;
    code: string;
    name: string;
    description: string | null;
    active: boolean;
    deletedAt: string | null;
    createdAt: string;
    updatedAt: string;
};

export type CodeNameRef = { id: string; code: string; name: string };

export type TreatmentWasteTypeLink = {
    wasteTypeId: string;
    wasteType: CodeNameRef;
    disposalSite: CodeNameRef | null;
};

export type TreatmentWithWasteTypes = Treatment & {
    wasteTypes: TreatmentWasteTypeLink[];
};

export type TreatmentWithDisposalSite = Treatment & {
    disposalSite: CodeNameRef | null;
};
