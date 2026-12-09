import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { Member, WasteRequest } from '@repo/shared';
import { AlertCircle, ChevronsUpDown } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../../../../lib/api-client';
import { cn } from '../../../../lib/utils';
import { wasteRequestsQueryKey } from '../../../../lib/order-query-keys';
import { Button } from '../../../../components/ui/button';
import { Label } from '../../../../components/ui/label';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../../../components/ui/dialog';
import { Popover, PopoverContent, PopoverTrigger } from '../../../../components/ui/popover';
import {
    Command,
    CommandEmpty,
    CommandGroup,
    CommandInput,
    CommandItem,
    CommandList,
} from '../../../../components/ui/command';
import { useOnlineStatus } from '../../../../hooks/use-online-status';
import { OnlineButton } from '@/components/OnlineButton';

export function WasteRequestAssigneeForm({
    wasteRequest,
    members,
    onDone,
}: {
    wasteRequest: WasteRequest;
    members: Member[];
    onDone: () => void;
}) {
    const isOnline = useOnlineStatus();
    const queryClient = useQueryClient();
    const [memberId, setMemberId] = useState<string>(wasteRequest.assignedMemberId ?? '');
    const [open, setOpen] = useState(false);
    const selectedMember = members.find((m) => m.id === memberId);

    const save = useMutation({
        mutationFn: (assignedMemberId: string | null) =>
            apiClient.patch<WasteRequest>(
                `/api/orders/${wasteRequest.id}/assignee`,
                { assignedMemberId },
            ),
        onSuccess: async () => {
            toast.success('Comercial actualizado.');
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
                <DialogTitle>Asignar comercial</DialogTitle>
                <DialogDescription>
                    Folio {wasteRequest.folio} — asigna un miembro de la organización a esta
                    solicitud. <br /> La asignación quedará registrada con tu usuario.
                </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                {save.error && (
                    <Alert variant="destructive">
                        <AlertCircle />
                        <AlertDescription>
                            {(save.error as ApiError).message ?? 'No se pudo asignar el comercial.'}
                        </AlertDescription>
                    </Alert>
                )}
                <div className="grid gap-2">
                    <Label htmlFor="wr-assignee">Comercial</Label>
                    <Popover open={open} onOpenChange={setOpen}>
                        <PopoverTrigger asChild>
                            <Button
                                id="wr-assignee"
                                type="button"
                                variant="outline"
                                role="combobox"
                                aria-expanded={open}
                                className={cn(
                                    'w-full justify-between font-normal',
                                    !selectedMember && 'text-muted-foreground',
                                )}
                            >
                                {selectedMember?.user.name ?? 'Selecciona un miembro'}
                                <ChevronsUpDown className="size-4 shrink-0 opacity-50" />
                            </Button>
                        </PopoverTrigger>
                        <PopoverContent
                            className="w-(--radix-popover-trigger-width) p-0"
                            align="start"
                        >
                            <Command>
                                <CommandInput placeholder="Buscar miembro…" />
                                <CommandList>
                                    <CommandEmpty>Sin resultados.</CommandEmpty>
                                    <CommandGroup>
                                        {members.map((m) => (
                                            <CommandItem
                                                key={m.id}
                                                value={m.user.name}
                                                data-checked={memberId === m.id ? 'true' : undefined}
                                                onSelect={() => {
                                                    setMemberId(m.id);
                                                    setOpen(false);
                                                }}
                                            >
                                                {m.user.name}
                                            </CommandItem>
                                        ))}
                                    </CommandGroup>
                                </CommandList>
                            </Command>
                        </PopoverContent>
                    </Popover>
                </div>
                <DialogFooter className="sm:justify-between">
                    <Button
                        type="button"
                        variant="ghost"
                        disabled={save.isPending || !wasteRequest.assignedMemberId}
                        onClick={() => save.mutate(null)}
                    >
                        {save.isPending ? 'Guardando…' : 'Desasignar'}
                    </Button>
                    <div className="flex flex-wrap items-center justify-end gap-2">
                        <Button type="button" variant="ghost" onClick={onDone}>
                            Cancelar
                        </Button>
                        <OnlineButton type="submit" disabled={save.isPending || !memberId || !isOnline}>
                            {save.isPending ? 'Guardando…' : 'Asignar'}
                        </OnlineButton>
                    </div>
                </DialogFooter>
            </form>
        </>
    );
}