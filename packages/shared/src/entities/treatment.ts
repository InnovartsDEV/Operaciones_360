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

export type TreatmentWithWasteTypeIds = Treatment & {
    wasteTypeIds: string[];
};