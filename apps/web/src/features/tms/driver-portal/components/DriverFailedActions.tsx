import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, RotateCcw, Trash2 } from 'lucide-react';
import {
    driverFailedActionsKey,
    driverFailedActionsQueryOptions,
    removeDriverFailedAction,
    type DriverFailedAction,
} from '../../../../lib/driver-failed-actions';
import { formatDateTime } from '../lib/driver-portal';
import { useDriverTerms } from '../lib/driver-terms';
import { useOnlineStatus } from '../../../../hooks/use-online-status';
import { Alert, AlertDescription, AlertTitle } from '../../../../components/ui/alert';
import { Button } from '../../../../components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../../../../components/ui/dialog';

type CollectionDetails = {
    manifestNumber?: string;
    receivedByName?: string;
    receivedByDocument?: string;
    signature?: File | null;
    photos?: unknown[];
    discharges?: unknown[];
};

function collectionSummary(variables: unknown, item: string, items: string) {
    if (!variables || typeof variables !== 'object') return null;
    const { manifestNumber, receivedByName, receivedByDocument, signature, photos, discharges } =
        variables as CollectionDetails;
    const parts: string[] = [];
    if (manifestNumber) parts.push(`Documento ${manifestNumber}`);
    if (receivedByName) parts.push(`Recibe ${receivedByName}`);
    if (receivedByDocument) parts.push(`Documento de quien recibe ${receivedByDocument}`);
    if (Array.isArray(discharges)) {
        parts.push(`${discharges.length} ${discharges.length === 1 ? item : items}`);
    }
    if (Array.isArray(photos)) {
        parts.push(`${photos.length} ${photos.length === 1 ? 'evidencia' : 'evidencias'}`);
    }
    if (signature) parts.push('Firma adjunta');
    return parts.length > 0 ? parts.join(' · ') : null;
}

function FailedActionItem({ entry }: { entry: DriverFailedAction }) {
    const queryClient = useQueryClient();
    const online = useOnlineStatus();
    const terms = useDriverTerms();
    const [confirmingDiscard, setConfirmingDiscard] = useState(false);
    const retry = useMutation<unknown, Error, Record<string, unknown>>({ mutationKey: entry.mutationKey });
    const summary = collectionSummary(entry.variables, terms.item, terms.items);

    async function remove() {
        await removeDriverFailedAction(entry.id);
        await queryClient.invalidateQueries({ queryKey: driverFailedActionsKey });
    }

    async function handleRetry() {
        await remove();
        retry.mutate({ ...(entry.variables as Record<string, unknown>), fromFailedList: true });
    }

    return (
        <li className="flex flex-col gap-2 rounded-lg border border-border p-3">
            <div className="flex flex-col gap-0.5">
                <span className="text-sm font-medium text-foreground">{entry.label}</span>
                {entry.occurredAt && (
                    <span className="text-xs text-muted-foreground">Hecha: {formatDateTime(entry.occurredAt)}</span>
                )}
                {summary && <span className="text-xs text-muted-foreground">{summary}</span>}
            </div>
            <p className="rounded-md bg-destructive/10 px-2 py-1.5 text-sm text-destructive">{entry.message}</p>
            <div className="flex flex-wrap gap-2">
                <Button type="button" size="sm" variant="outline" disabled={!online} onClick={() => void handleRetry()}>
                    <RotateCcw aria-hidden="true" />
                    Reintentar
                </Button>
                {confirmingDiscard ? (
                    <Button type="button" size="sm" variant="destructive" onClick={() => void remove()}>
                        <Trash2 aria-hidden="true" />
                        Sí, descartar
                    </Button>
                ) : (
                    <Button type="button" size="sm" variant="ghost" onClick={() => setConfirmingDiscard(true)}>
                        Descartar
                    </Button>
                )}
            </div>
        </li>
    );
}

export function DriverFailedActions() {
    const [open, setOpen] = useState(false);
    const { data: entries = [] } = useQuery(driverFailedActionsQueryOptions());

    if (entries.length === 0) return null;

    return (
        <>
            <Alert variant="destructive">
                <AlertTriangle />
                <AlertTitle>
                    {entries.length === 1
                        ? '1 acción no se pudo sincronizar'
                        : `${entries.length} acciones no se pudieron sincronizar`}
                </AlertTitle>
                <AlertDescription className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <span>Revisa el motivo y reinténtala o descártala.</span>
                    <Button type="button" size="sm" variant="outline" onClick={() => setOpen(true)}>
                        Revisar
                    </Button>
                </AlertDescription>
            </Alert>
            <Dialog open={open} onOpenChange={setOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Acciones sin sincronizar</DialogTitle>
                        <DialogDescription>
                            Se hicieron sin conexión y el sistema las rechazó al enviarlas. Siguen guardadas en este
                            dispositivo hasta que las reintentes o descartes.
                        </DialogDescription>
                    </DialogHeader>
                    <ul className="flex max-h-[60vh] flex-col gap-3 overflow-y-auto">
                        {entries.map((entry) => (
                            <FailedActionItem key={entry.id} entry={entry} />
                        ))}
                    </ul>
                </DialogContent>
            </Dialog>
        </>
    );
}
