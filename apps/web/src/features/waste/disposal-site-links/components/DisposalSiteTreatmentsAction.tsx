import type { DisposalSite } from '@repo/shared';
import type { RowActionDialogProps } from '../../../../lib/extensions';
import { DisposalSiteTreatmentsDialog } from './DisposalSiteTreatmentsDialog';

export function DisposalSiteTreatmentsAction({ target, onClose }: RowActionDialogProps<DisposalSite>) {
    return target ? <DisposalSiteTreatmentsDialog site={target} onClose={onClose} /> : null;
}
