import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { overdueCarteraActionsSchema, type Client } from '@repo/shared';
import { AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../../../../lib/api-client';
import { useOnlineStatus } from '../../../../hooks/use-online-status';
import { Button } from '../../../../components/ui/button';
import { Label } from '../../../../components/ui/label';
import { Textarea } from '../../../../components/ui/textarea';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { DialogDescription, DialogHeader, DialogTitle } from '../../../../components/ui/dialog';
import { clientsQueryKey } from './ClientForm';

export function ClientOverdueCarteraActionsForm({ client, onDone }: { client: Client; onDone: () => void }) {
    const queryClient = useQueryClient();
    const isOnline = useOnlineStatus();
    const allowed = !client.allowOverdueCarteraActions;
    const [reason, setReason] = useState('');
    const [error, setError] = useState<string | null>(null);

    const save = useMutation({
        mutationFn: (body: { allowed: boolean; reason: string }) =>
            apiClient.patch<Client>(`/api/clients/${client.id}/overdue-cartera-actions`, body),
        onSuccess: async () => {
            toast.success(
                allowed
                    ? `${client.name} puede realizar acciones con cartera vencida.`
                    : `${client.name} vuelve a bloquearse por cartera vencida.`,
            );
            await queryClient.invalidateQueries({ queryKey: clientsQueryKey });
            onDone();
        },
        onError: (err) => {
            setError((err as ApiError).message ?? 'No se pudo guardar el cambio.');
        },
    });

    function handleSubmit(event: FormEvent) {
        event.preventDefault();
        const parsed = overdueCarteraActionsSchema.safeParse({ allowed, reason });
        if (!parsed.success) {
            setError(parsed.error.issues[0]?.message ?? 'Revisa el motivo.');
            return;
        }
        setError(null);
        save.mutate(parsed.data);
    }

    return (
        <>
            <DialogHeader>
                <DialogTitle>
                    {allowed ? 'Permitir acciones con cartera' : 'Quitar permiso de acciones con cartera'}
                </DialogTitle>
                <DialogDescription>
                    {allowed
                        ? `${client.name} podrá solicitar entregas y entregas recurrentes desde el portal aunque tenga cartera vencida.`
                        : `${client.name} volverá a quedar bloqueado para solicitar entregas si tiene cartera vencida.`}
                </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                {client.allowOverdueCarteraActions && client.overdueCarteraActionsReason && (
                    <p className="rounded-lg border border-border px-3 py-2 text-sm text-muted-foreground">
                        Motivo actual: {client.overdueCarteraActionsReason}
                    </p>
                )}
                {error && (
                    <Alert variant="destructive">
                        <AlertCircle />
                        <AlertDescription>{error}</AlertDescription>
                    </Alert>
                )}
                <div className="grid gap-2">
                    <Label htmlFor="overdue-cartera-reason">Motivo</Label>
                    <Textarea
                        id="overdue-cartera-reason"
                        value={reason}
                        onChange={(event) => setReason(event.target.value)}
                        maxLength={500}
                        rows={4}
                        placeholder="Queda registrado en la auditoría"
                        required
                    />
                </div>
                <div className="flex flex-wrap justify-end gap-2">
                    <Button type="button" variant="ghost" onClick={onDone}>
                        Cancelar
                    </Button>
                    <Button
                        type="submit"
                        variant={allowed ? 'default' : 'destructive'}
                        disabled={save.isPending || !isOnline}
                    >
                        {save.isPending ? 'Guardando…' : allowed ? 'Permitir' : 'Quitar permiso'}
                    </Button>
                </div>
            </form>
        </>
    );
}
