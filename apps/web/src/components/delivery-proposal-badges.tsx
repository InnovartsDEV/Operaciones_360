import {
    DELIVERY_PROPOSAL_KIND_LABELS,
    DELIVERY_PROPOSAL_STATUS_LABELS,
    type DeliveryProposal,
    type DeliveryProposalStatus,
} from '@repo/shared';
import { Badge } from './ui/badge';
import { cn } from '@/lib/utils';

const STATUS_CLASS: Record<DeliveryProposalStatus, string> = {
    PENDIENTE:
        'border-amber-500/35 bg-amber-500/15 text-amber-700 dark:border-amber-400/35 dark:bg-amber-400/15 dark:text-amber-300',
    APROBADA:
        'border-emerald-500/30 bg-emerald-500/12 text-emerald-700 dark:border-emerald-400/35 dark:bg-emerald-400/15 dark:text-emerald-300',
    RECHAZADA:
        'border-red-500/30 bg-red-500/12 text-red-700 dark:border-red-400/35 dark:bg-red-400/15 dark:text-red-300',
    CANCELADA:
        'border-zinc-400/30 bg-zinc-500/10 text-zinc-600 dark:border-zinc-500/35 dark:bg-zinc-400/10 dark:text-zinc-400',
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
