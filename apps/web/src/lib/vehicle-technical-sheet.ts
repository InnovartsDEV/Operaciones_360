import type { VehicleTechnicalSheetField } from '@repo/shared';

export type VehicleTechnicalSheetStepId = 'card' | 'identification' | 'features' | 'owner';

export const VEHICLE_TECHNICAL_SHEET_GROUPS: {
    id: Exclude<VehicleTechnicalSheetStepId, 'card'>;
    title: string;
    fields: VehicleTechnicalSheetField[];
}[] = [
    {
        id: 'identification',
        title: 'Identificación',
        fields: ['licenseNumber', 'plate', 'vin', 'engineNumber', 'serialNumber', 'chassisNumber'],
    },
    {
        id: 'features',
        title: 'Características',
        fields: [
            'brand',
            'line',
            'modelYear',
            'engineDisplacementCc',
            'color',
            'serviceType',
            'vehicleClass',
            'bodyType',
            'fuelType',
            'capacity',
            'powerHp',
            'doors',
        ],
    },
    {
        id: 'owner',
        title: 'Propietario y matrícula',
        fields: ['ownerName', 'ownerIdentification', 'registrationDate', 'issueDate', 'transitAuthority'],
    },
];

export const VEHICLE_TECHNICAL_SHEET_STEPS: {
    id: VehicleTechnicalSheetStepId;
    title: string;
}[] = [{ id: 'card', title: 'Tarjeta' }, ...VEHICLE_TECHNICAL_SHEET_GROUPS.map(({ id, title }) => ({ id, title }))];

export function stepOfField(field: VehicleTechnicalSheetField): VehicleTechnicalSheetStepId {
    return VEHICLE_TECHNICAL_SHEET_GROUPS.find((group) => group.fields.includes(field))?.id ?? 'card';
}
