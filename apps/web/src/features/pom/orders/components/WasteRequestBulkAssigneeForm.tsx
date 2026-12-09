import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { Member, WasteRequest } from '@repo/shared';
import { ChevronsUpDown } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient } from '../../../../lib/api-client';
import { cn } from '../../../../lib/utils';
import { wasteRequestsQueryKey } from '../../../../lib/order-query-keys';
import { Button } from '../../../../components/ui/button';
import { Label } from '../../../../components/ui/label';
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

export function WasteRequestBulkAssigneeForm({
    wasteRequestIds,
    members,
    onDone,
}: {
    wasteRequestIds: string[];
    members: Member[];
    onDone: () => void;
}) {
    const isOnline = useOnlineStatus();
    const queryClient = useQueryClient();
    const [memberId, setMemberId] = useState<string>('');
    const [open, setOpen] = useState(false);
    const selectedMember = members.find((m) => m.id === memberId);
    const total = wasteRequestIds.length;

    const save = useMutation({
        mutationFn: async (assignedMemberId: string | null) => {
            const results = await Promise.allSettled(
                wasteRequestIds.map((id) =>
                    apiClient.patch<WasteRequest>(`/api/orders/${id}/assignee`, {
                        assignedMemberId,
                    }),
                ),
            );
            const failed = results.filter((r) => r.status === 'rejected').length;
            return { failed, succeeded: results.length - failed };
        },
        onSuccess: async ({ succeeded, failed }) => {
            await queryClient.invalidateQueries({ queryKey: wasteRequestsQueryKey });
            if (failed === 0) {
                toast.success(
                    succeeded === 1
                        ? '1 solicitud actualizada.'
                        : `${succeeded} solicitudes actualizadas.`,
                );
            } else {
                toast.warning(`${succeeded} de ${succeeded + failed} solicitudes actualizadas.`);
            }
            onDone();
        },
        onError: () => toast.error('No se pudo actualizar las solicitudes.'),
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
                    {total === 1
                        ? '1 solicitud seleccionada'
                        : `${total} solicitudes seleccionadas`}{' '}
                    — asigna un miembro de la organización a todas ellas. La asignación quedará
                    registrada con tu usuario.
                </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                <div className="grid gap-2">
                    <Label htmlFor="wr-bulk-assignee">Comercial</Label>
                    <Popover open={open} onOpenChange={setOpen}>
                        <PopoverTrigger asChild>
                            <Button
                                id="wr-bulk-assignee"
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
                        disabled={save.isPending}
                        onClick={() => save.mutate(null)}
                    >
                        {save.isPending ? 'Guardando…' : 'Quitar asignación a todas'}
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
