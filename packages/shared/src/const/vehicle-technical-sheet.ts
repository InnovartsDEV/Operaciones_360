export const VEHICLE_TECHNICAL_SHEET_TEXT_FIELDS = [
    'licenseNumber',
    'plate',
    'brand',
    'line',
    'color',
    'serviceType',
    'vehicleClass',
    'bodyType',
    'fuelType',
    'capacity',
    'engineNumber',
    'vin',
    'serialNumber',
    'chassisNumber',
    'ownerName',
    'ownerIdentification',
    'transitAuthority',
] as const;

export const VEHICLE_TECHNICAL_SHEET_INTEGER_FIELDS = ['modelYear', 'engineDisplacementCc', 'powerHp', 'doors'] as const;

export const VEHICLE_TECHNICAL_SHEET_DATE_FIELDS = ['registrationDate', 'issueDate'] as const;

export type VehicleTechnicalSheetTextField = (typeof VEHICLE_TECHNICAL_SHEET_TEXT_FIELDS)[number];
export type VehicleTechnicalSheetIntegerField = (typeof VEHICLE_TECHNICAL_SHEET_INTEGER_FIELDS)[number];
export type VehicleTechnicalSheetDateField = (typeof VEHICLE_TECHNICAL_SHEET_DATE_FIELDS)[number];
export type VehicleTechnicalSheetField =
    | VehicleTechnicalSheetTextField
    | VehicleTechnicalSheetIntegerField
    | VehicleTechnicalSheetDateField;

export const VEHICLE_TECHNICAL_SHEET_FIELDS: VehicleTechnicalSheetField[] = [
    ...VEHICLE_TECHNICAL_SHEET_TEXT_FIELDS,
    ...VEHICLE_TECHNICAL_SHEET_INTEGER_FIELDS,
    ...VEHICLE_TECHNICAL_SHEET_DATE_FIELDS,
];

export const VEHICLE_TECHNICAL_SHEET_LABELS: Record<VehicleTechnicalSheetField, string> = {
    licenseNumber: 'Número de licencia de tránsito',
    plate: 'Placa',
    brand: 'Marca',
    line: 'Línea',
    modelYear: 'Modelo',
    engineDisplacementCc: 'Cilindraje (cc)',
    color: 'Color',
    serviceType: 'Servicio',
    vehicleClass: 'Clase de vehículo',
    bodyType: 'Tipo de carrocería',
    fuelType: 'Combustible',
    capacity: 'Capacidad',
    engineNumber: 'Número de motor',
    vin: 'VIN',
    serialNumber: 'Número de serie',
    chassisNumber: 'Número de chasis',
    powerHp: 'Potencia (HP)',
    doors: 'Puertas',
    ownerName: 'Propietario',
    ownerIdentification: 'Identificación del propietario',
    registrationDate: 'Fecha de matrícula',
    issueDate: 'Fecha de expedición',
    transitAuthority: 'Organismo de tránsito',
};

export const VEHICLE_REGISTRATION_CARD_OCR_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

export const VEHICLE_REGISTRATION_CARD_OCR_MAX_BYTES = 10 * 1024 * 1024;

export function normalizeVehiclePlate(value: string): string {
    return value.toUpperCase().replace(/[\s-]/g, '');
}
