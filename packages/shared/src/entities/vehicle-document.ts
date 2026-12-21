import type { VehicleDocumentType } from '../const/vehicle-documents';

export type VehicleDocumentStatus = 'VIGENTE' | 'POR_VENCER' | 'VENCIDO' | 'SIN_DOCUMENTO';

export type VehicleDocumentUploader = 'DRIVER' | 'STAFF';

export type VehicleDocumentView = {
    type: VehicleDocumentType;
    label: string;
    required: boolean;
    requiresExpiry: boolean;
    status: VehicleDocumentStatus;
    hasFile: boolean;
    fileName: string | null;
    mimeType: string | null;
    expiresAt: string | null;
    daysRemaining: number | null;
    uploadedAt: string | null;
    uploadedBy: VehicleDocumentUploader | null;
};

export type DriverVehicle = {
    id: string;
    plate: string;
    name: string | null;
    documents: VehicleDocumentView[];
};
