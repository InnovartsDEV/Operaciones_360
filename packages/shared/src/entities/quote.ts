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

export type QuoteAuthorizationDocuments = {
    quoteDocumentCatalog: QuoteRequiredDocument[];
    uploadedQuoteDocuments: QuoteDocument[];
    missingQuoteDocumentCodes: string[];
    signableDocuments: QuoteDocument[];
    optionalDocumentCatalog: QuoteRequiredDocument[];
    uploadedOptionalDocuments: QuoteDocument[];
};
