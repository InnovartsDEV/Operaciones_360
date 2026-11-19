import type { ClientCreditStudyStatus } from '../schemas/waste-request';

export type Client = {
    id: string;
    organizationId: string;
    code: string;
    name: string;
    document: string;
    documentNumber: string | null;
    isActive: boolean;
    isBusinessAgent: boolean;
    legalRepresentative: string | null;
    legalRepresentativeDocument: string | null;
    legalRepresentativeDocumentPlace: string | null;
    daysDelinquent: number;
    environmentalAuthorityNum: string | null;
    address: string | null;
    phone: string | null;
    contact: string;
    email: string | null;
    billingEmail: string | null;
    economicActivity: string;
    admissionDate: string;
    city: string;
    deparment: string;
    country: string;
    domiciliary: boolean;
    idAssignedMember: string | null;
    isShip: boolean;
    isRouteSheet: boolean;
    isCheckEnabled: boolean | null;
    tolerance: number | null;
    validationType: number;
    isHospital: boolean;
    requiresExitWeighing: boolean;
    creditStatus: string;
    siesaVerified: boolean;
    creditStudyStatus: ClientCreditStudyStatus | null;
    creditLimit: number | null;
    creditStudyReason: string | null;
    creditStudyAt: string | null;
    creditStudyBy: string | null;
    allowOverdueCarteraActions: boolean;
    overdueCarteraActionsReason: string | null;
    overdueCarteraActionsAt: string | null;
    overdueCarteraActionsBy: string | null;
    deletedAt: string | null;
    createdAt: string;
    updatedAt: string;
};

export function clientContactEmail(client: {
    billingEmail?: string | null;
    email?: string | null;
}): string | null {
    return firstEmailAddress(client.billingEmail) ?? firstEmailAddress(client.email);
}

function firstEmailAddress(value: string | null | undefined): string | null {
    return value?.split(/[;,\s]+/).find((part) => part.length > 0) ?? null;
}
