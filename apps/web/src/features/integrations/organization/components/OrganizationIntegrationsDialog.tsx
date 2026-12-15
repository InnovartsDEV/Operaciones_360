import type { OrganizationRow, RowActionDialogProps } from '../../../../lib/extensions';
import { ResponsiveDialog, ResponsiveDialogContent } from '../../../../components/responsive-dialog';
import { OrganizationIntegrationsForm } from './OrganizationIntegrationsForm';

export function OrganizationIntegrationsDialog({ target, onClose }: RowActionDialogProps<OrganizationRow>) {
    return (
        <ResponsiveDialog open={!!target} onOpenChange={(open) => !open && onClose()}>
            <ResponsiveDialogContent size="wide" fixedChrome>
                {target && (
                    <OrganizationIntegrationsForm
                        key={target.id}
                        organization={{ id: target.id, name: target.name, slug: target.slug }}
                    />
                )}
            </ResponsiveDialogContent>
        </ResponsiveDialog>
    );
}
