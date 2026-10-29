export const VEHICLE_DOCUMENT_TYPES = {
    SOAT: 'SOAT',
    TECNOMECANICA: 'TECNOMECANICA',
    POLIZA_AMBIENTAL: 'POLIZA_AMBIENTAL',
} as const;

export type VehicleDocumentType = (typeof VEHICLE_DOCUMENT_TYPES)[keyof typeof VEHICLE_DOCUMENT_TYPES];

export const VEHICLE_DOCUMENT_TYPE_VALUES: VehicleDocumentType[] = Object.values(VEHICLE_DOCUMENT_TYPES);

export const VEHICLE_DOCUMENT_LABELS: Record<VehicleDocumentType, string> = {
    SOAT: 'SOAT',
    TECNOMECANICA: 'Revisión técnico-mecánica',
    POLIZA_AMBIENTAL: 'Póliza ambiental',
};

export const VEHICLE_DOCUMENT_ALERT_DAYS = 30;

export const VEHICLE_DOCUMENT_MIN_EXPIRY_DATE = '2000-01-01';

export function isVehicleDocumentType(value: unknown): value is VehicleDocumentType {
    return typeof value === 'string' && (VEHICLE_DOCUMENT_TYPE_VALUES as string[]).includes(value);
}

export const DEPARTURE_CHECKLIST_KEYS = ['documents', 'maintenance', 'fuel', 'safetyKit'] as const;

export type DepartureChecklistKey = (typeof DEPARTURE_CHECKLIST_KEYS)[number];

export const DEPARTURE_CHECKLIST_LABELS: Record<DepartureChecklistKey, string> = {
    documents: 'Documentos al día',
    maintenance: 'Mantenimiento verificado',
    fuel: 'Combustible completo',
    safetyKit: 'Kit de seguridad revisado',
};
