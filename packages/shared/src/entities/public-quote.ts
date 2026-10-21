import type { WasteRequestStatus } from './waste-request';
import type { OrganizationBranding } from './organization-branding';

export type PublicQuoteDocument = {
    id: string;
    name: string;
    mimeType: string;
    documentKind: string;
};

export type PublicQuoteRequiredDocument = {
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
    unitValue: number | null;
    lineValue: number | null;
};

export type QuoteBreakdown = {
    items: QuoteBreakdownItem[];
    disposalSubtotal: number | null;
    tripsCount: number | null;
    vehicleTariffValue: number | null;
    transportValue: number | null;
    total: number | null;
    quotedValue: number | null;
};

export type PublicQuote = {
    folio: string;
    organizationName: string;
    branding: OrganizationBranding;
    status: WasteRequestStatus;
    clientId: string | null;
    carteraCheckFailed: boolean | null;
    pendienteDeProgramacion: boolean;
    quotedValue: number | null;
    quoteObservations: string | null;
    expiresAt: string;
    respondedAt: string | null;
    documents: PublicQuoteDocument[];
    quoteDocumentCatalog: PublicQuoteRequiredDocument[];
    uploadedQuoteDocuments: PublicQuoteDocument[];
    missingQuoteDocumentCodes: string[];
    signableDocuments: PublicQuoteDocument[];
    optionalDocumentCatalog: PublicQuoteRequiredDocument[];
    uploadedOptionalDocuments: PublicQuoteDocument[];
    breakdown: QuoteBreakdown;
};

export type QuoteAuthorizationDocuments = Pick<
    PublicQuote,
    | 'quoteDocumentCatalog'
    | 'uploadedQuoteDocuments'
    | 'missingQuoteDocumentCodes'
    | 'signableDocuments'
    | 'optionalDocumentCatalog'
    | 'uploadedOptionalDocuments'
>;
