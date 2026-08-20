import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { Member, WasteRequest } from '@repo/shared';
import { AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../../lib/api-client';
import { wasteRequestsQueryKey } from './WasteRequestForm';
import { Button } from '../ui/button';
import { Label } from '../ui/label';
import { Alert, AlertDescription } from '../ui/alert';
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../ui/dialog';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '../ui/select';

export function WasteRequestAssigneeForm({
    wasteRequest,
    members,
    onDone,
}: {
    wasteRequest: WasteRequest;
    members: Member[];
    onDone: () => void;
}) {
    const queryClient = useQueryClient();
    const [memberId, setMemberId] = useState<string>(wasteRequest.assignedMemberId ?? '');

    const save = useMutation({
        mutationFn: (assignedMemberId: string | null) =>
            apiClient.patch<WasteRequest>(
                `/api/waste-requests/${wasteRequest.id}/assignee`,
                { assignedMemberId },
            ),
        onSuccess: async () => {
            toast.success('Responsable actualizado.');
            await queryClient.invalidateQueries({ queryKey: wasteRequestsQueryKey });
            await queryClient.invalidateQueries({
                queryKey: ['waste-request', wasteRequest.id],
            });
            onDone();
        },
        onError: (error) =>
            toast.error((error as ApiError).message ?? 'No se pudo asignar el responsable.'),
    });

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        if (!memberId) return;
        save.mutate(memberId);
    }

    return (
        <>
            <DialogHeader>
                <DialogTitle>Asignar responsable</DialogTitle>
                <DialogDescription>
                    Folio {wasteRequest.folio} — asigna un miembro de la organización a esta
                    solicitud. La asignación quedará registrada con tu usuario.
                </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                {save.error && (
                    <Alert variant="destructive">
                        <AlertCircle />
                        <AlertDescription>
                            {(save.error as ApiError).message ?? 'No se pudo asignar el responsable.'}
                        </AlertDescription>
                    </Alert>
                )}
                <div className="grid gap-2">
                    <Label htmlFor="wr-assignee">Responsable</Label>
                    <Select value={memberId || undefined} onValueChange={setMemberId}>
                        <SelectTrigger id="wr-assignee" className="w-full">
                            <SelectValue placeholder="Selecciona un miembro" />
                        </SelectTrigger>
                        <SelectContent>
                            {members.map((m) => (
                                <SelectItem key={m.id} value={m.id}>
                                    {m.user.name}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
                <DialogFooter className="flex items-center justify-between gap-2 sm:justify-between">
                    <Button
                        type="button"
                        variant="ghost"
                        disabled={save.isPending || !wasteRequest.assignedMemberId}
                        onClick={() => save.mutate(null)}
                    >
                        {save.isPending ? 'Guardando…' : 'Desasignar'}
                    </Button>
                    <div className="flex items-center gap-2">
                        <Button type="button" variant="ghost" onClick={onDone}>
                            Cancelar
                        </Button>
                        <Button type="submit" disabled={save.isPending || !memberId}>
                            {save.isPending ? 'Guardando…' : 'Asignar'}
                        </Button>
                    </div>
                </DialogFooter>
            </form>
        </>
    );
}