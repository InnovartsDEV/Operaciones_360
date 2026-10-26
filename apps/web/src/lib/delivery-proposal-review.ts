import type { DeliveryProposal } from '@repo/shared';
import { formatDateOnly } from './date-only';

export const deliveryProposalsQueryKey = ['delivery-proposals'] as const;
export const deliveryProposalsPendingCountQueryKey = ['delivery-proposals', 'pending-count'] as const;

export function deliveryProposalDetailQueryKey(id: string) {
    return ['delivery-proposal', id] as const;
}

export function formatProposalPeriod(proposal: DeliveryProposal): string {
    if (proposal.kind !== 'ENTREGA_RECURRENTE') {
        const dated = proposal.trips
            .filter((trip) => !!trip.date)
            .sort((a, b) => `${a.date} ${a.time ?? ''}`.localeCompare(`${b.date} ${b.time ?? ''}`));
        const first = dated[0];
        if (!first?.date) return '—';
        const when = first.time ? `${formatDateOnly(first.date)} ${first.time}` : formatDateOnly(first.date);
        const others = proposal.trips.length - 1;
        return others > 0 ? `${when} · +${others} ${others === 1 ? 'vehículo' : 'vehículos'}` : when;
    }
    const days = proposal.recurringWeekdays.length > 0 ? proposal.recurringWeekdays.join(', ') : '—';
    const validity =
        proposal.recurringFrom && proposal.recurringTo
            ? `${formatDateOnly(proposal.recurringFrom)} – ${formatDateOnly(proposal.recurringTo)}`
            : null;
    const time = proposal.trips.find((trip) => trip.time)?.time;
    return [days, validity, time].filter(Boolean).join(' · ');
}

export function formatProposedDate(value: string): string {
    return new Date(value).toLocaleDateString('es-CO');
}

export function formatProposedAt(value: string): string {
    const date = new Date(value);
    return `${date.toLocaleDateString('es-CO')} ${date.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' })}`;
}
