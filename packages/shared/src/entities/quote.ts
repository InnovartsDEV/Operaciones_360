import type { SystemTemplateCode } from '../const/system-templates';

export type QuoteDocument = {
    id: string;
    name: string;
    mimeType: string;
    documentKind: string;
};

export type QuoteRequiredDocument = {
    code: string;
    name: string;
    maxFiles: number;
    templateUrl: string | null;
};

export type QuoteBreakdownItem = {
    wasteTypeName: string;
    treatmentName: string | null;
    quantity: number;
    unitName: string;
    listValue: number | null;
    unitValue: number | null;
    isNegotiated: boolean;
    lineValue: number | null;
};

export type QuoteBreakdown = {
    items: QuoteBreakdownItem[];
    disposalSubtotal: number | null;
    tripsCount: number | null;
    listVehicleTariffValue: number | null;
    vehicleTariffValue: number | null;
    vehicleIsNegotiated: boolean;
    transportValue: number | null;
    total: number | null;
    quotedValue: number | null;
    vatRate: number | null;
    vatValue: number | null;
    totalWithVat: number | null;
    adjustment: number | null;
};

export type QuoteAuthorizationDocuments = {
    quoteDocumentCatalog: QuoteRequiredDocument[];
    uploadedQuoteDocuments: QuoteDocument[];
    missingQuoteDocumentCodes: string[];
    signableDocuments: QuoteDocument[];
    optionalDocumentCatalog: QuoteRequiredDocument[];
    uploadedOptionalDocuments: QuoteDocument[];
};

export type QuotePreviewDocument = {
    templateCode: SystemTemplateCode;
    label: string;
    templateId: string;
    versionNumber: number;
    payload: Record<string, unknown>;
};
