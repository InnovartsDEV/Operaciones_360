export type WasteType = {
    id: string;
    organizationId: string;
    code: string;
    name: string;
    description: string | null;
    codigoRespel: string | null;
    peligroso: boolean;
    ordinario: boolean;
    defaultMeasurementUnitId: string | null;
    lockMeasurementUnit: boolean;
    active: boolean;
    deletedAt: string | null;
    createdAt: string;
    updatedAt: string;
};

export type WasteTypeFlags = {
    codigoRespel: string | null;
    peligroso: boolean;
    ordinario?: boolean;
};

export function isHazardousWasteType(wasteType: WasteTypeFlags | null | undefined): boolean {
    if (!wasteType) return false;
    if (wasteType.peligroso) return true;
    return typeof wasteType.codigoRespel === 'string' && wasteType.codigoRespel.trim().length > 0;
}

export function isOrdinaryWasteType(wasteType: WasteTypeFlags | null | undefined): boolean {
    return wasteType?.ordinario === true;
}

export type WasteTypePage = { items: WasteType[]; total: number };
