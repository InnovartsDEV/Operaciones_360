// Catalog codes seeded as system ParameterTypes (see apps/api/prisma/seed.ts)
// for the waste request form (CU-01) — shared between the internal form
// (apps/web, reads /api/parameters directly) and the public form (reads
// them through /api/public/waste-requests/:orgSlug/catalogs, unauthenticated).
export const WASTE_REQUEST_CATALOG_CODES = {
    documentType: 'TIPO_DOCUMENTO',
    wasteType: 'TIPO_RESIDUO',
    measurementUnit: 'UNIDAD_MEDIDA',
    vehicleType: 'TIPO_VEHICULO',
    pickupFrequency: 'FRECUENCIA_RECOLECCION',
    requiredDocument: 'DOCUMENTO_REQUERIDO',
    formTemplate: 'FORMATO_DESCARGABLE',
    dataPolicy: 'POLITICA_DATOS',
} as const;

// Parameter.code of the document type that requires requesterRut (RN vista).
export const NIT_DOCUMENT_TYPE_CODE = 'NIT';
