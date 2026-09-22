export const WASTE_REQUEST_CATALOG_CODES = {
    documentType: 'TIPO_DOCUMENTO',
    wasteType: 'TIPO_RESIDUO',
    measurementUnit: 'UNIDAD_MEDIDA',
    vehicleType: 'TIPO_VEHICULO',
    pickupFrequency: 'FRECUENCIA_RECOLECCION',
    requiredDocument: 'DOCUMENTO_REQUERIDO',
    requiredQuoteDocument: 'DOCUMENTO_REQUERIDO_COTIZACION',
    formTemplate: 'FORMATO_DESCARGABLE',
    dataPolicy: 'POLITICA_DATOS',
    approvalDocument: 'DOCUMENTO_APROBACION',
    signableDocument: 'DOCUMENTO_PARA_FIRMA',
} as const;

export const NIT_DOCUMENT_TYPE_CODE = 'NIT';

export const RUT_DOCUMENT_CODE = 'RUT';

export function isSupportDocument(attributes: Record<string, unknown>): boolean {
    return attributes?.supportDocument === true;
}
