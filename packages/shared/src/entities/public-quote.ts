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
