import type { AxleConfiguration } from '../entities/axle-configuration';
import type { Parameter } from '../entities/parameter';
import type { SelectOption } from '../schemas/common';

export const DOCUMENT_CATALOG_CODES = {
    clientDocument: 'DOCUMENTO_REQUERIDO',
    deliverableDocument: 'DOCUMENTO_ENTREGABLE',
} as const;

export type DocumentCatalogCode = (typeof DOCUMENT_CATALOG_CODES)[keyof typeof DOCUMENT_CATALOG_CODES];

export const WASTE_REQUEST_CATALOG_CODES = {
    documentType: 'TIPO_DOCUMENTO',
    measurementUnit: 'UNIDAD_MEDIDA',
    vehicleType: 'TIPO_VEHICULO',
    vehicleDocument: 'DOCUMENTO_VEHICULO',
    pickupFrequency: 'FRECUENCIA_RECOLECCION',
    clientDocument: DOCUMENT_CATALOG_CODES.clientDocument,
    deliverableDocument: DOCUMENT_CATALOG_CODES.deliverableDocument,
} as const;

export const DOCUMENT_CATALOG_ATTRIBUTES = {
    cuando: 'cuando',
    dondeSeVe: 'dondeSeVe',
    maxFiles: 'maxFiles',
    url: 'url',
} as const;

export const CUANDO = {
    SOLICITUD_OBLIGATORIO: 'SOLICITUD_OBLIGATORIO',
    SOLICITUD_OPCIONAL: 'SOLICITUD_OPCIONAL',
    COTIZACION_OBLIGATORIO: 'COTIZACION_OBLIGATORIO',
    COTIZACION_OPCIONAL: 'COTIZACION_OPCIONAL',
    AMBOS_OPCIONAL: 'AMBOS_OPCIONAL',
    INTERNO: 'INTERNO',
} as const;

export type Cuando = (typeof CUANDO)[keyof typeof CUANDO];

export const CUANDO_VALUES = Object.values(CUANDO) as Cuando[];

export const CUANDO_LABELS: Record<Cuando, string> = {
    SOLICITUD_OBLIGATORIO: 'Obligatorio para clientes nuevos al solicitar',
    SOLICITUD_OPCIONAL: 'Opcional al solicitar el servicio',
    COTIZACION_OBLIGATORIO: 'Obligatorio para autorizar la cotización',
    COTIZACION_OPCIONAL: 'Opcional al autorizar la cotización',
    AMBOS_OPCIONAL: 'Opcional al solicitar y al autorizar',
    INTERNO: 'Lo carga el personal, no se pide al cliente',
};

export const CUANDO_OPTIONS: SelectOption[] = CUANDO_VALUES.map((value) => ({
    value,
    label: CUANDO_LABELS[value],
}));

export function isCuando(value: unknown): value is Cuando {
    return typeof value === 'string' && (CUANDO_VALUES as string[]).includes(value);
}

export const DONDE_SE_VE = {
    FORMULARIO: 'FORMULARIO',
    POLITICA_DATOS: 'POLITICA_DATOS',
    COTIZACION: 'COTIZACION',
    POR_SOLICITUD: 'POR_SOLICITUD',
} as const;

export type DondeSeVe = (typeof DONDE_SE_VE)[keyof typeof DONDE_SE_VE];

export const DONDE_SE_VE_VALUES = Object.values(DONDE_SE_VE) as DondeSeVe[];

export const DONDE_SE_VE_LABELS: Record<DondeSeVe, string> = {
    FORMULARIO: 'Formato descargable en el formulario',
    POLITICA_DATOS: 'Política que el cliente acepta en el formulario',
    COTIZACION: 'Se envía con la cotización (correo y portal)',
    POR_SOLICITUD: 'Lo sube el personal en cada solicitud (ej. contrato)',
};

export const DONDE_SE_VE_OPTIONS: SelectOption[] = DONDE_SE_VE_VALUES.map((value) => ({
    value,
    label: DONDE_SE_VE_LABELS[value],
}));

export function isDondeSeVe(value: unknown): value is DondeSeVe {
    return typeof value === 'string' && (DONDE_SE_VE_VALUES as string[]).includes(value);
}

export type WasteRequestCatalogs<T = Parameter> = {
    documentType: T[];
    measurementUnit: T[];
    vehicleType: T[];
    axleConfiguration: AxleConfiguration[];
    pickupFrequency: T[];
    requiredDocument: T[];
    requiredQuoteDocument: T[];
    formTemplate: T[];
    dataPolicy: T[];
    approvalDocument: T[];
    signableDocument: T[];
};

export type WasteRequestCatalogKey = keyof WasteRequestCatalogs;

export const WASTE_REQUEST_CATALOG_KEYS: readonly WasteRequestCatalogKey[] = [
    'documentType',
    'measurementUnit',
    'vehicleType',
    'pickupFrequency',
    'requiredDocument',
    'requiredQuoteDocument',
    'formTemplate',
    'dataPolicy',
    'approvalDocument',
    'signableDocument',
];

export const NIT_DOCUMENT_TYPE_CODE = 'NIT';

export const RUT_DOCUMENT_CODE = 'RUT';

export const QUOTE_DOCUMENT_CODE = 'COTIZACION';

export const CONTRACT_DOCUMENT_CODE = 'CONTRATO';

export const SIGNED_CONTRACT_DOCUMENT_CODE = 'CONTRATO_FIRMADO';

export function isSupportDocument(attributes: Record<string, unknown>): boolean {
    return attributes?.supportDocument === true;
}
