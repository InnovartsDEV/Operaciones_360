import { useState } from 'react';
import type { DeliveryProposal } from '@repo/shared';
import { CalendarCheck } from 'lucide-react';
import { formatProposalPeriod } from '../../../../lib/delivery-proposal-review';
import { usePermissions } from '../../../../lib/permissions';
import { DeliveryProposalKindLabel, DeliveryProposalStatusBadge } from '../../../../components/delivery-proposal-badges';
import { DeliveryProposalReviewForm } from '../../../../components/forms/DeliveryProposalReviewForm';
import { ResponsiveDialog, ResponsiveDialogContent } from '../../../../components/responsive-dialog';
import { Button } from '../../../../components/ui/button';

export function WasteRequestDeliveryProposalsSection({ proposals }: { proposals: DeliveryProposal[] | undefined }) {
    const { can } = usePermissions();
    const [reviewTarget, setReviewTarget] = useState<string | null>(null);

    if (!can('deliveryProposal', 'read') || !proposals || proposals.length === 0) return null;

    const canApprove = can('deliveryProposal', 'approve');

    return (
        <section className="flex flex-col gap-3 rounded-lg border border-border bg-muted/30 p-4">
            <div className="flex items-center gap-2">
                <div className="flex size-6 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                    <CalendarCheck className="size-3.5" />
                </div>
                <h3 className="text-sm font-semibold text-foreground">Programaciones del cliente</h3>
            </div>
            <ul className="flex flex-col divide-y divide-border">
                {proposals.map((proposal) => (
                    <li key={proposal.id} className="flex flex-wrap items-center justify-between gap-3 py-2 text-sm">
                        <div className="flex min-w-0 flex-col gap-0.5">
                            <span className="font-medium text-foreground">{proposal.folio}</span>
                            <span className="text-muted-foreground">
                                <DeliveryProposalKindLabel proposal={proposal} />
                            </span>
                            <span className="text-muted-foreground">{formatProposalPeriod(proposal)}</span>
                        </div>
                        <div className="flex items-center gap-2">
                            <DeliveryProposalStatusBadge proposal={proposal} />
                            <Button size="sm" variant="outline" onClick={() => setReviewTarget(proposal.id)}>
                                {proposal.status === 'PENDIENTE' && canApprove ? 'Revisar' : 'Ver'}
                            </Button>
                        </div>
                    </li>
                ))}
            </ul>
            <ResponsiveDialog open={!!reviewTarget} onOpenChange={(open) => !open && setReviewTarget(null)}>
                <ResponsiveDialogContent size="wide">
                    {reviewTarget && (
                        <DeliveryProposalReviewForm
                            key={reviewTarget}
                            proposalId={reviewTarget}
                            onDone={() => setReviewTarget(null)}
                        />
                    )}
                </ResponsiveDialogContent>
            </ResponsiveDialog>
        </section>
    );
}
