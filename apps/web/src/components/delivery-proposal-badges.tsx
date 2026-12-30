import {
    DELIVERY_PROPOSAL_KIND_LABELS,
    DELIVERY_PROPOSAL_STATUS_LABELS,
    type DeliveryProposal,
    type DeliveryProposalStatus,
} from '@repo/shared';
import { Badge } from './ui/badge';
import { cn } from '@/lib/utils';
import { TONE_BADGE_CLASS } from '@/lib/tone-colors';

const STATUS_CLASS: Record<DeliveryProposalStatus, string> = {
    PENDIENTE: TONE_BADGE_CLASS.amber,
    APROBADA: TONE_BADGE_CLASS.emerald,
    RECHAZADA: TONE_BADGE_CLASS.red,
    CANCELADA: TONE_BADGE_CLASS.zinc,
};

export function DeliveryProposalStatusBadge({
    proposal,
}: {
    proposal: Pick<DeliveryProposal, 'status' | 'reviewAdjusted'>;
}) {
    const label =
        proposal.status === 'APROBADA' && proposal.reviewAdjusted
            ? 'Aprobada con cambios'
            : DELIVERY_PROPOSAL_STATUS_LABELS[proposal.status];
    return (
        <Badge variant="outline" className={cn(STATUS_CLASS[proposal.status])}>
            {label}
        </Badge>
    );
}

export function DeliveryProposalKindLabel({
    proposal,
}: {
    proposal: Pick<DeliveryProposal, 'kind' | 'isReplacement'>;
}) {
    return (
        <span className="flex flex-wrap items-center gap-1.5">
            <span>{DELIVERY_PROPOSAL_KIND_LABELS[proposal.kind]}</span>
            {proposal.isReplacement && <Badge variant="secondary">Cambio</Badge>}
        </span>
    );
}
