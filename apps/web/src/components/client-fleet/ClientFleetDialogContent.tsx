import type { Client } from '@repo/shared';
import { DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ClientFleetPanel } from './ClientFleetPanel';

export function ClientFleetDialogContent({ client, canEdit }: { client: Client; canEdit: boolean }) {
    return (
        <>
            <DialogHeader className="border-b border-border px-6 py-4">
                <DialogTitle>Flota de {client.name}</DialogTitle>
                <DialogDescription>
                    Vehículos y conductores con los que el cliente lleva sus residuos a planta.
                </DialogDescription>
            </DialogHeader>
            <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
                <ClientFleetPanel
                    basePath={`/api/clients/${client.id}/fleet`}
                    catalogsPath="/api/waste-requests/catalogs"
                    canEdit={canEdit}
                    internal
                />
            </div>
        </>
    );
}
