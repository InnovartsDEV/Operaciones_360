import {
    isOrderClosedCategory,
    type OrganizationBranding,
    type OrganizationModuleCode,
    type SequenceFormat,
    type WasteRequest,
} from '@repo/shared';

export const portalCurrency = new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
});

export const portalDate = new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium', timeZone: 'America/Bogota' });

export const portalShortDate = new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short', timeZone: 'America/Bogota' });

export const portalDateTime = new Intl.DateTimeFormat('es-CO', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'America/Bogota',
});

const portalWeightNumber = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 2 });

export function portalWeight(value: number): string {
    return `${portalWeightNumber.format(value)} kg`;
}

export type ClientPortalOrganization = {
    organizationId: string;
    organizationName: string;
    organizationSlug: string;
    clientId: string | null;
    clientSiesaVerified: boolean;
    wasteEnabled: boolean;
    enabledModules: OrganizationModuleCode[];
    weighingTicketFormat?: SequenceFormat;
    branding?: OrganizationBranding | null;
};

export function newRequestLabel(organizations?: ClientPortalOrganization[]): string {
    if (!organizations?.length) return 'Nueva solicitud';
    if (!organizations.every((organization) => organization.wasteEnabled)) {
        return 'Nueva solicitud';
    }
    const quotesEnabled = organizations.every((organization) =>
        organization.enabledModules.includes('QUOTES'),
    );
    if (quotesEnabled && organizations.some((organization) => !organization.clientSiesaVerified)) {
        return 'Nueva solicitud de cotización';
    }
    return 'Nueva solicitud de recolección';
}

export function wasteSummary(
    wasteRequest: WasteRequest,
    terms: { item: string; items: string } = { item: 'residuo', items: 'residuos' },
): string {
    const labels = wasteRequest.items
        .map((item) => item.wasteType?.name)
        .filter((name): name is string => !!name);
    if (labels.length) return labels.join(' · ');
    const count = wasteRequest.items.length;
    return `${count} ${count === 1 ? terms.item : terms.items}`;
}

export function needsClientResponse(wasteRequest: WasteRequest): boolean {
    return wasteRequest.workflowState.category === 'QUOTED';
}

export function isOpenRequest(wasteRequest: WasteRequest): boolean {
    return !isOrderClosedCategory(wasteRequest.workflowState.category);
}

export function requestsSummaryLine(requests: WasteRequest[]): string {
    const awaiting = requests.filter(needsClientResponse).length;
    const open = requests.filter(isOpenRequest).length;
    return awaiting
        ? `${awaiting} espera tu respuesta · ${open} en curso`
        : `${open} en curso · ${requests.length} en total`;
}

