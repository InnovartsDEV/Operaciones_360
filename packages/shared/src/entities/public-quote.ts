import type { WasteRequestStatus } from './waste-request';
import type { OrganizationBranding } from './organization-branding';

export type PublicQuoteDocument = {
    id: string;
    name: string;
    mimeType: string;
};

export type PublicQuote = {
    folio: string;
    organizationName: string;
    branding: OrganizationBranding;
    status: WasteRequestStatus;
    pendienteDeProgramacion: boolean;
    quotedValue: number | null;
    quoteObservations: string | null;
    expiresAt: string;
    respondedAt: string | null;
    documents: PublicQuoteDocument[];
};
