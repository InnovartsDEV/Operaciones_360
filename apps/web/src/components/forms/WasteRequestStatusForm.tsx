import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
    WASTE_REQUEST_STATUS_TRANSITIONS,
    type UpdateWasteRequestStatus,
    type WasteRequest,
    type WasteRequestStatus,
} from '@repo/shared';
import { AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../../lib/api-client';
import { wasteRequestsQueryKey } from './WasteRequestForm';
import { Button } from '../ui/button';
import { Label } from '../ui/label';
import { Textarea } from '../ui/textarea';
import { Alert, AlertDescription } from '../ui/alert';
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../ui/dialog';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '../ui/select';

const STATUS_LABEL: Record<WasteRequestStatus, string> = {
    PENDIENTE: 'Pendiente',
    PROGRAMADA: 'Programada',
    PENDIENTE_VALIDACION_CARTERA: 'Pendiente validación cartera',
    RETENIDA_CARTERA: 'Retenida por cartera',
    PENDIENTE_VALIDACION_CLIENTE: 'Pendiente validación de cliente',
    PENDIENTE_COTIZACION: 'Pendiente cotización',
    COTIZADA: 'Cotizada',
    ACEPTADA_CLIENTE: 'Aceptada por el cliente',
    RECHAZADA_CLIENTE: 'Rechazada por el cliente',
};

export function WasteRequestStatusForm({
    wasteRequest,
    onDone,
}: {
    wasteRequest: WasteRequest;
    onDone: () => void;
}) {
    const queryClient = useQueryClient();
    // Mirrors the backend's SYSTEM_OR_CLIENT_ONLY_STATUSES rejection — these
    // are never a manual destination, only system logic or the client
    // (via the portal) assigns them.
    const destinations = (WASTE_REQUEST_STATUS_TRANSITIONS[wasteRequest.status] ?? []).filter(
        (s) =>
            s !== 'PENDIENTE_VALIDACION_CARTERA' &&
            s !== 'PENDIENTE_VALIDACION_CLIENTE' &&
            s !== 'ACEPTADA_CLIENTE' &&
            s !== 'RECHAZADA_CLIENTE',
    );
    const reasonRequired =
        wasteRequest.status === 'RETENIDA_CARTERA' ||
        wasteRequest.status === 'PENDIENTE_VALIDACION_CARTERA' ||
        wasteRequest.status === 'RECHAZADA_CLIENTE';

    const [status, setStatus] = useState<WasteRequestStatus | ''>('');
    const [reason, setReason] = useState('');

    const save = useMutation({
        mutationFn: () => {
            const body: UpdateWasteRequestStatus = {
                status: status as WasteRequestStatus,
                ...(reason.trim() ? { reason: reason.trim() } : {}),
            };
            return apiClient.patch<WasteRequest>(
                `/api/waste-requests/${wasteRequest.id}/status`,
                body,
            );
        },
        onSuccess: async () => {
            toast.success('Estado actualizado.');
            await queryClient.invalidateQueries({ queryKey: wasteRequestsQueryKey });
            await queryClient.invalidateQueries({
                queryKey: ['waste-request', wasteRequest.id],
            });
            onDone();
        },
    });

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        if (!status) return;
        if (reasonRequired && !reason.trim()) return;
        save.mutate();
    }

    return (
        <>
            <DialogHeader>
                <DialogTitle>Cambiar estado</DialogTitle>
                <DialogDescription>
                    Folio {wasteRequest.folio} — actual: {STATUS_LABEL[wasteRequest.status]}
                </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                {save.error && (
                    <Alert variant="destructive">
                        <AlertCircle />
                        <AlertDescription>
                            {(save.error as ApiError).message ?? 'No se pudo cambiar el estado.'}
                        </AlertDescription>
                    </Alert>
                )}
                <div className="grid gap-2">
                    <Label htmlFor="wr-status">Nuevo estado</Label>
                    <Select
                        value={status || undefined}
                        onValueChange={(value) => setStatus(value as WasteRequestStatus)}
                    >
                        <SelectTrigger id="wr-status" className="w-full">
                            <SelectValue placeholder="Selecciona" />
                        </SelectTrigger>
                        <SelectContent>
                            {destinations.map((s) => (
                                <SelectItem key={s} value={s}>
                                    {STATUS_LABEL[s]}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
                <div className="grid gap-2">
                    <Label htmlFor="wr-reason">
                        Motivo{reasonRequired ? ' (obligatorio)' : ' (opcional)'}
                    </Label>
                    <Textarea
                        id="wr-reason"
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        maxLength={500}
                        rows={3}
                        required={reasonRequired}
                    />
                </div>
                <DialogFooter>
                    <Button type="button" variant="ghost" onClick={onDone}>
                        Cancelar
                    </Button>
                    <Button
                        type="submit"
                        disabled={
                            !status ||
                            save.isPending ||
                            (reasonRequired && !reason.trim())
                        }
                    >
                        {save.isPending ? 'Guardando…' : 'Confirmar'}
                    </Button>
                </DialogFooter>
            </form>
        </>
    );
}
