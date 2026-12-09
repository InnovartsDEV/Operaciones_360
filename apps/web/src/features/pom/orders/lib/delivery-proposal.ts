import { DELIVERY_PROPOSAL_STATUS_LABELS, type DeliveryProposal } from '@repo/shared';

export type ProposalBadgeVariant = 'default' | 'secondary' | 'outline' | 'destructive';

export function deliveryProposalStatusLabel(proposal: Pick<DeliveryProposal, 'status' | 'reviewAdjusted'>): string {
    if (proposal.status === 'APROBADA' && proposal.reviewAdjusted) return 'Aprobada con cambios';
    return DELIVERY_PROPOSAL_STATUS_LABELS[proposal.status];
}

export function deliveryProposalStatusVariant(
    proposal: Pick<DeliveryProposal, 'status' | 'reviewAdjusted'>,
): ProposalBadgeVariant {
    if (proposal.status === 'APROBADA') return 'default';
    if (proposal.status === 'RECHAZADA') return 'destructive';
    if (proposal.status === 'PENDIENTE') return 'secondary';
    return 'outline';
}

export function proposalWasAdjusted(proposal: DeliveryProposal): boolean {
    return proposal.status === 'APROBADA' && proposal.reviewAdjusted;
}

export function pendingReplacementServiceIds(proposals: DeliveryProposal[] | undefined): Set<string> {
    const ids = new Set<string>();
    for (const proposal of proposals ?? []) {
        if (proposal.status === 'PENDIENTE' && proposal.replacesScheduledServiceId) {
            ids.add(proposal.replacesScheduledServiceId);
        }
    }
    return ids;
}

export function pendingReplacementRouteIds(proposals: DeliveryProposal[] | undefined): Set<string> {
    const ids = new Set<string>();
    for (const proposal of proposals ?? []) {
        if (proposal.status === 'PENDIENTE' && proposal.replacesFixedRouteId) {
            ids.add(proposal.replacesFixedRouteId);
        }
    }
    return ids;
}

export function tripForService(proposals: DeliveryProposal[] | undefined, serviceId: string) {
    for (const proposal of proposals ?? []) {
        const trip = proposal.trips.find((item) => item.scheduledServiceId === serviceId);
        if (trip) return trip;
    }
    return null;
}

export function tripForRoute(proposals: DeliveryProposal[] | undefined, routeId: string) {
    const proposal = (proposals ?? []).find(
        (item) => item.createdFixedRouteId === routeId && item.status === 'APROBADA',
    );
    return proposal?.trips[0] ?? null;
}
