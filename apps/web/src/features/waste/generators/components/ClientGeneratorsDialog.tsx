import type { Client } from '@repo/shared';
import { usePermissions } from '../../../../lib/permissions';
import type { RowActionDialogProps } from '../../../../lib/extensions';
import { DialogDescription, DialogHeader, DialogTitle } from '../../../../components/ui/dialog';
import { ResponsiveDialog, ResponsiveDialogContent } from '@/components/responsive-dialog';
import { GeneratorsPanel } from './GeneratorsPanel';

export function ClientGeneratorsDialog({ target, onClose }: RowActionDialogProps<Client>) {
    const { can } = usePermissions();
    return (
        <ResponsiveDialog open={!!target} onOpenChange={(open) => !open && onClose()}>
            <ResponsiveDialogContent size="detail" fixedChrome>
                {target && (
                    <>
                        <DialogHeader className="border-b border-border px-6 py-4">
                            <DialogTitle>Generadores de {target.name}</DialogTitle>
                            <DialogDescription>
                                Empresas o personas que generan los residuos de este cliente. Un generador puede
                                estar en varios clientes.
                            </DialogDescription>
                        </DialogHeader>
                        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
                            <GeneratorsPanel
                                basePath={`/api/clients/${target.id}/generators`}
                                canAdd={can('client', 'update')}
                                canEdit={can('client', 'update')}
                                canRemove={can('client', 'update')}
                            />
                        </div>
                    </>
                )}
            </ResponsiveDialogContent>
        </ResponsiveDialog>
    );
}
