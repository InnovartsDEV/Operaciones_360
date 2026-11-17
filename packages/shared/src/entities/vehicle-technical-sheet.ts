import type { VehicleTechnicalSheetField } from '../const/vehicle-technical-sheet';

export type VehicleTechnicalSheetValues = {
    licenseNumber: string | null;
    plate: string | null;
    brand: string | null;
    line: string | null;
    modelYear: number | null;
    engineDisplacementCc: number | null;
    color: string | null;
    serviceType: string | null;
    vehicleClass: string | null;
    bodyType: string | null;
    fuelType: string | null;
    capacity: string | null;
    engineNumber: string | null;
    vin: string | null;
    serialNumber: string | null;
    chassisNumber: string | null;
    powerHp: number | null;
    doors: number | null;
    ownerName: string | null;
    ownerIdentification: string | null;
    registrationDate: string | null;
    issueDate: string | null;
    transitAuthority: string | null;
};

export type VehicleRegistrationCardFile = {
    fileName: string;
    mimeType: string;
    uploadedAt: string;
};

export type VehicleTechnicalSheetView = VehicleTechnicalSheetValues & {
    id: string;
    vehicleId: string;
    card: VehicleRegistrationCardFile | null;
    extractedByOcr: boolean;
    updatedByUserId: string | null;
    createdAt: string;
    updatedAt: string;
};

export type VehicleRegistrationCardOcrResult = {
    fields: VehicleTechnicalSheetValues;
    unreadFields: VehicleTechnicalSheetField[];
    warnings: string[];
};
