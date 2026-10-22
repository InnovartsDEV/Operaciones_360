import type { OrganizationBranding, WasteRequest, WasteRequestStatus } from '@repo/shared';

export const portalCurrency = new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
});

export const portalDate = new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium' });

export const portalShortDate = new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short' });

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
    branding?: OrganizationBranding | null;
};

export function wasteSummary(wasteRequest: WasteRequest): string {
    const labels = wasteRequest.items
        .map((item) => item.wasteType?.name)
        .filter((name): name is string => !!name);
    if (labels.length) return labels.join(' · ');
    const count = wasteRequest.items.length;
    return `${count} residuo${count === 1 ? '' : 's'}`;
}

export function needsClientResponse(wasteRequest: WasteRequest): boolean {
    return wasteRequest.status === 'COTIZADA';
}

export function isOpenRequest(wasteRequest: WasteRequest): boolean {
    return wasteRequest.status !== 'CERRADA' && wasteRequest.status !== 'RECHAZADA';
}

export function requestsSummaryLine(requests: WasteRequest[]): string {
    const awaiting = requests.filter(needsClientResponse).length;
    const open = requests.filter(isOpenRequest).length;
    return awaiting
        ? `${awaiting} espera tu respuesta · ${open} en curso`
        : `${open} en curso · ${requests.length} en total`;
}

export const RAIL_STEPS: { status: WasteRequestStatus; label: string }[] = [
    { status: 'PENDIENTE_COTIZACION', label: 'Recibida' },
    { status: 'COTIZADA', label: 'Cotizada' },
    { status: 'PROGRAMADA', label: 'Programada' },
    { status: 'CERRADA', label: 'Completada' },
];

function isNewClientPendingCreation(wasteRequest: WasteRequest): boolean {
    return (
        wasteRequest.status === 'BLOQUEADA' &&
        !wasteRequest.clientSiesaVerified &&
        !!wasteRequest.quoteRespondedAt
    );
}

export function railStepIndex(wasteRequest: WasteRequest): number {
    if (isNewClientPendingCreation(wasteRequest)) {
        return RAIL_STEPS.findIndex((step) => step.status === 'COTIZADA');
    }
    const normalized =
        wasteRequest.status === 'PENDIENTE' ? 'PENDIENTE_COTIZACION' : wasteRequest.status;
    return Math.max(
        0,
        RAIL_STEPS.findIndex((step) => step.status === normalized),
    );
}

export function showsRail(wasteRequest: WasteRequest): boolean {
    if (isNewClientPendingCreation(wasteRequest)) return true;
    return wasteRequest.status !== 'BLOQUEADA' && wasteRequest.status !== 'RECHAZADA';
}
