import { useState, type FormEvent } from 'react';
import type { WasteRequest } from '@repo/shared';
import { AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { ApiError } from '../../../../lib/api-client';
import { Button } from '../../../../components/ui/button';
import { Label } from '../../../../components/ui/label';
import { Textarea } from '../../../../components/ui/textarea';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../../../components/ui/dialog';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '../../../../components/ui/select';
import { Skeleton } from '../../../../components/ui/skeleton';
import { useOnlineStatus } from '../../../../hooks/use-online-status';
import { OnlineButton } from '@/components/OnlineButton';
import { useApplyOrderAction, useOrderTransitions } from '../api/workflow';

export function WasteRequestStatusForm({
    wasteRequest,
    initialAction,
    onDone,
}: {
    wasteRequest: WasteRequest;
    initialAction?: string;
    onDone: () => void;
}) {
    const isOnline = useOnlineStatus();
    const transitions = useOrderTransitions(wasteRequest.id);
    const [action, setAction] = useState(initialAction ?? '');
    const [reason, setReason] = useState('');

    const options = (transitions.data?.actions ?? []).filter((option) => option.allowed);
    const selected = options.find((option) => option.action === action);
    const reasonRequired = selected?.requiresReason ?? true;
    const save = useApplyOrderAction(wasteRequest.id);

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        if (!selected || selected.missing.length > 0) return;
        if (reasonRequired && !reason.trim()) return;
        save.mutate(
            { action: selected.action, ...(reason.trim() ? { reason: reason.trim() } : {}) },
            {
                onSuccess: () => {
                    toast.success('Estado actualizado.');
                    onDone();
                },
            },
        );
    }

    return (
        <>
            <DialogHeader>
                <DialogTitle>Cambiar estado</DialogTitle>
                <DialogDescription>
                    Folio {wasteRequest.folio} — actual: {wasteRequest.workflowState.name}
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
                    {transitions.isLoading ? (
                        <Skeleton className="h-8 w-full" />
                    ) : (
                        <Select value={action || undefined} onValueChange={setAction}>
                            <SelectTrigger id="wr-status" className="w-full">
                                <SelectValue placeholder="Selecciona" />
                            </SelectTrigger>
                            <SelectContent>
                                {options.map((option) => (
                                    <SelectItem
                                        key={option.action}
                                        value={option.action}
                                        disabled={option.missing.length > 0}
                                    >
                                        {option.label}
                                        {option.missing.length > 0 &&
                                            ` (falta ${option.missing.map((item) => item.label.toLowerCase()).join(', ')})`}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    )}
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
                    <OnlineButton
                        type="submit"
                        disabled={
                            !selected ||
                            selected.missing.length > 0 ||
                            save.isPending ||
                            !isOnline ||
                            (reasonRequired && !reason.trim())
                        }
                    >
                        {save.isPending ? 'Guardando…' : 'Confirmar'}
                    </OnlineButton>
                </DialogFooter>
            </form>
        </>
    );
}
