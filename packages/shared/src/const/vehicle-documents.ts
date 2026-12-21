export type VehicleDocumentType = string;

export const VEHICLE_DOCUMENT_CATALOG_CODE = 'DOCUMENTO_VEHICULO';

export const VEHICLE_DOCUMENT_ATTRIBUTES = {
    requiresExpiry: 'requiresExpiry',
    required: 'required',
} as const;

export type VehicleDocumentCatalogAttributes = {
    requiresExpiry: boolean;
    required: boolean;
};

export const DEFAULT_VEHICLE_DOCUMENT_ATTRIBUTES: VehicleDocumentCatalogAttributes = {
    requiresExpiry: true,
    required: true,
};

export function parseVehicleDocumentAttributes(
    attributes: Record<string, unknown> | null | undefined,
): VehicleDocumentCatalogAttributes {
    const requiresExpiry = attributes?.[VEHICLE_DOCUMENT_ATTRIBUTES.requiresExpiry];
    const required = attributes?.[VEHICLE_DOCUMENT_ATTRIBUTES.required];
    return {
        requiresExpiry: typeof requiresExpiry === 'boolean' ? requiresExpiry : DEFAULT_VEHICLE_DOCUMENT_ATTRIBUTES.requiresExpiry,
        required: typeof required === 'boolean' ? required : DEFAULT_VEHICLE_DOCUMENT_ATTRIBUTES.required,
    };
}

export const STANDARD_VEHICLE_DOCUMENTS = [
    {
        code: 'SOAT',
        name: 'SOAT',
        attributes: { ...DEFAULT_VEHICLE_DOCUMENT_ATTRIBUTES },
    },
    {
        code: 'TECNOMECANICA',
        name: 'Revisión técnico-mecánica',
        attributes: { ...DEFAULT_VEHICLE_DOCUMENT_ATTRIBUTES },
    },
] as const;

export const WASTE_VEHICLE_DOCUMENT = {
    code: 'POLIZA_AMBIENTAL',
    name: 'Póliza ambiental',
    attributes: { ...DEFAULT_VEHICLE_DOCUMENT_ATTRIBUTES },
} as const;

export const VEHICLE_DOCUMENT_ALERT_DAYS = 30;

export const VEHICLE_DOCUMENT_MIN_EXPIRY_DATE = '2000-01-01';

export const DEPARTURE_CHECKLIST_KEYS = ['documents', 'maintenance', 'fuel', 'safetyKit'] as const;

export type DepartureChecklistKey = string;

export type DepartureChecklist = Record<string, boolean>;

export const DEPARTURE_CHECKLIST_LABELS: Record<(typeof DEPARTURE_CHECKLIST_KEYS)[number], string> = {
    documents: 'Documentos al día',
    maintenance: 'Mantenimiento verificado',
    fuel: 'Combustible completo',
    safetyKit: 'Kit de seguridad revisado',
};
