export const CLIENT_TARIFF_GENERATION_STATUSES = ['GENERADA', 'PENDIENTE_REVISION'] as const;
export type ClientTariffGenerationStatus = (typeof CLIENT_TARIFF_GENERATION_STATUSES)[number];

export const CLIENT_TARIFF_GENERATION_STATUS_LABEL: Record<ClientTariffGenerationStatus, string> = {
    GENERADA: 'Generada',
    PENDIENTE_REVISION: 'Pendiente de revisión',
};

export const CLIENT_TARIFF_KINDS = ['RESIDUO', 'VEHICULO'] as const;
export type ClientTariffKind = (typeof CLIENT_TARIFF_KINDS)[number];

export const CLIENT_TARIFF_GENERATION_SOURCES = ['PORTAL_ACEPTACION'] as const;
export type ClientTariffGenerationSource = (typeof CLIENT_TARIFF_GENERATION_SOURCES)[number];

export const TARIFF_GENERATION_PENDING_CODES = [
    'ITEM_SIN_TARIFA',
    'TRANSPORTE_SIN_TARIFA',
    'TARIFA_RESIDUO_NO_DISPONIBLE',
    'TARIFA_VEHICULO_NO_DISPONIBLE',
    'SIN_COTIZACION',
    'SIN_CONTRATO',
    'SIN_CONTRATO_FIRMADO',
    'SIN_VIGENCIA_CONTRATO',
] as const;
export type TariffGenerationPendingCode = (typeof TARIFF_GENERATION_PENDING_CODES)[number];

export const TARIFF_GENERATION_PENDING_MESSAGE: Record<TariffGenerationPendingCode, string> = {
    ITEM_SIN_TARIFA: 'El residuo no tiene tarifa o valor acordado.',
    TRANSPORTE_SIN_TARIFA: 'La solicitud requiere transporte y no tiene tarifa de vehículo o valor acordado.',
    TARIFA_RESIDUO_NO_DISPONIBLE: 'La tarifa del residuo está eliminada, inactiva o vencida.',
    TARIFA_VEHICULO_NO_DISPONIBLE: 'La tarifa de transporte está eliminada, inactiva o vencida.',
    SIN_COTIZACION: 'No se encontró la cotización generada.',
    SIN_CONTRATO: 'No se encontró el contrato generado.',
    SIN_CONTRATO_FIRMADO: 'No se encontró el contrato firmado por el cliente.',
    SIN_VIGENCIA_CONTRATO: 'El contrato no tiene fechas de inicio y terminación válidas.',
};

export type TariffGenerationPending = {
    code: TariffGenerationPendingCode;
    itemId: string | null;
    message: string;
};

export type ClientTariffGeneration = {
    id: string;
    organizationId: string;
    clientId: string;
    wasteRequestId: string;
    folio: string;
    cotizacionDocumentId: string | null;
    contratoDocumentId: string | null;
    contratoFirmadoDocumentId: string | null;
    contractStartDate: string | null;
    contractEndDate: string | null;
    status: ClientTariffGenerationStatus;
    pendientes: TariffGenerationPending[];
    source: ClientTariffGenerationSource;
    actorUserId: string | null;
    createdAt: string;
};

export type ClientTariffVersion = {
    id: string;
    generacionId: string;
    organizationId: string;
    clientId: string;
    tipo: ClientTariffKind;
    tarifaResiduoId: string | null;
    tarifaVehiculoId: string | null;
    clienteTarifaResiduoId: string | null;
    clienteTarifaVehiculoId: string | null;
    wasteTypeId: string | null;
    tratamientoId: string | null;
    measurementUnitId: string | null;
    vehicleTypeId: string | null;
    valorLista: number | null;
    valorNegociado: number | null;
    valorAcordado: number;
    validFrom: string;
    validUntil: string | null;
    supersededAt: string | null;
    supersededById: string | null;
    createdAt: string;
};
