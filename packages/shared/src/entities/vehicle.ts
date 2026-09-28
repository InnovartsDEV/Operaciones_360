import type { VehicleDocumentView } from './vehicle-document';

export type Vehicle = {
    id: string;
    organizationId: string;
    plate: string;
    name: string | null;
    vehicleTypeId: string | null;
    isActive: boolean;
    requiresWeighing: boolean;
    deletedAt: string | null;
    createdAt: string;
    updatedAt: string;
    documents: VehicleDocumentView[];
};
