import { MEASUREMENT_UNIT_FACTOR_ATTRIBUTE, STANDARD_MEASUREMENT_UNITS } from '../lib/measurement-units';
import { VEHICLE_DOCUMENT_CATALOG_CODE } from './vehicle-documents';
import { WASTE_REQUEST_CATALOG_CODES } from './waste-request-catalogs';

export type StandardCatalogEntry = {
    code: string;
    name: string;
    attributes?: Record<string, unknown>;
};

export type StandardCatalog = {
    typeCode: string;
    label: string;
    entries: readonly StandardCatalogEntry[];
};

export const STANDARD_CATALOGS: readonly StandardCatalog[] = [
    {
        typeCode: WASTE_REQUEST_CATALOG_CODES.documentType,
        label: 'Tipos de documento',
        entries: [
            { code: 'CC', name: 'Cédula de ciudadanía' },
            { code: 'NIT', name: 'NIT' },
            { code: 'CE', name: 'Cédula de extranjería' },
            { code: 'PP', name: 'Pasaporte' },
            { code: 'TI', name: 'Tarjeta de identidad' },
        ],
    },
    {
        typeCode: WASTE_REQUEST_CATALOG_CODES.vehicleType,
        label: 'Tipos de vehículo',
        entries: [
            { code: 'CAMIONETA', name: 'Camioneta' },
            { code: 'CAMION_SENCILLO', name: 'Camión sencillo' },
            { code: 'DOBLETROQUE', name: 'Doble troque' },
            { code: 'VOLQUETA', name: 'Volqueta' },
            { code: 'TRACTOCAMION', name: 'Tractocamión' },
        ],
    },
    {
        typeCode: WASTE_REQUEST_CATALOG_CODES.measurementUnit,
        label: 'Unidades de medida',
        entries: STANDARD_MEASUREMENT_UNITS.map((unit) => ({
            code: unit.code,
            name: unit.name,
            attributes: { [MEASUREMENT_UNIT_FACTOR_ATTRIBUTE]: unit.factor },
        })),
    },
    {
        typeCode: WASTE_REQUEST_CATALOG_CODES.pickupFrequency,
        label: 'Frecuencias',
        entries: [
            { code: 'UNICA', name: 'Única vez' },
            { code: 'DIARIA', name: 'Diaria' },
            { code: 'SEMANAL', name: 'Semanal' },
            { code: 'QUINCENAL', name: 'Quincenal' },
            { code: 'MENSUAL', name: 'Mensual' },
        ],
    },
    {
        typeCode: VEHICLE_DOCUMENT_CATALOG_CODE,
        label: 'Documentos de vehículo',
        entries: [
            {
                code: 'SOAT',
                name: 'SOAT',
                attributes: { requiresExpiry: true, required: true },
            },
            {
                code: 'TECNOMECANICA',
                name: 'Revisión técnico-mecánica',
                attributes: { requiresExpiry: true, required: true },
            },
        ],
    },
];
