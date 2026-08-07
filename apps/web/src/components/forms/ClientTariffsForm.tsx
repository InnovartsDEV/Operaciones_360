import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Client, ClientTariffWithTariff, Tariff } from '@repo/shared';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../../lib/api-client';
import { tariffsQueryKey } from './TariffForm';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { Checkbox } from '../ui/checkbox';
import { Skeleton } from '../ui/skeleton';
import { SheetHeader, SheetTitle, SheetDescription } from '../ui/sheet';

const currencyFormatter = new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
});

export function ClientTariffsForm({ client }: { client: Client }) {
    const queryClient = useQueryClient();
    const assignmentsQueryKey = ['client-tariffs', client.id];

    const { data: tariffsPage, isPending: tariffsPending } = useQuery({
        queryKey: tariffsQueryKey,
        queryFn: () => apiClient.get<{ items: Tariff[]; total: number }>('/api/tariffs'),
    });

    const { data: assignments, isPending: assignmentsPending } = useQuery({
        queryKey: assignmentsQueryKey,
        queryFn: () =>
            apiClient.get<ClientTariffWithTariff[]>(`/api/clients/${client.id}/tariffs`),
    });

    const assignedByTariffId = new Map((assignments ?? []).map((a) => [a.tariffId, a]));
    const [negotiatedDrafts, setNegotiatedDrafts] = useState<Record<string, string>>({});

    const assign = useMutation({
        mutationFn: ({ tariffId, negotiatedValue }: { tariffId: string; negotiatedValue: number | null }) =>
            apiClient.post(`/api/clients/${client.id}/tariffs`, { tariffId, negotiatedValue }),
        onSuccess: async () => {
            await queryClient.invalidateQueries({ queryKey: assignmentsQueryKey });
            toast.success('Tarifa asignada.');
        },
        onError: (error) => toast.error((error as ApiError).message ?? 'No se pudo asignar la tarifa.'),
    });

    const unassign = useMutation({
        mutationFn: (tariffId: string) =>
            apiClient.delete(`/api/clients/${client.id}/tariffs/${tariffId}`),
        onSuccess: async () => {
            await queryClient.invalidateQueries({ queryKey: assignmentsQueryKey });
            toast.success('Tarifa desasignada.');
        },
        onError: (error) => toast.error((error as ApiError).message ?? 'No se pudo desasignar la tarifa.'),
    });

    const isPending = tariffsPending || assignmentsPending;
    const tariffs = tariffsPage?.items;

    return (
        <>
            <SheetHeader>
                <SheetTitle>Tarifas de {client.name}</SheetTitle>
                <SheetDescription>
                    Asigna las tarifas que este cliente puede seleccionar al crear una solicitud, con un
                    valor negociado opcional.
                </SheetDescription>
            </SheetHeader>
            <div className="flex flex-col gap-3 px-4 pb-6">
                {isPending && (
                    <>
                        <Skeleton className="h-16 w-full" />
                        <Skeleton className="h-16 w-full" />
                    </>
                )}

                {!isPending && !tariffs?.length && (
                    <p className="text-sm text-muted-foreground">Todavía no hay tarifas creadas.</p>
                )}

                {tariffs?.map((tariff) => {
                    const assignment = assignedByTariffId.get(tariff.id);
                    const isAssigned = !!assignment;
                    const draft =
                        negotiatedDrafts[tariff.id] ?? (assignment?.negotiatedValue?.toString() ?? '');

                    return (
                        <div key={tariff.id} className="flex flex-col gap-2 rounded-lg border border-border p-3">
                            <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                    <Checkbox
                                        checked={isAssigned}
                                        disabled={assign.isPending || unassign.isPending}
                                        onCheckedChange={(checked) => {
                                            if (checked) {
                                                const value = draft.trim() ? Number(draft) : null;
                                                assign.mutate({ tariffId: tariff.id, negotiatedValue: value });
                                            } else {
                                                unassign.mutate(tariff.id);
                                            }
                                        }}
                                    />
                                    <span className="text-sm font-medium">{tariff.name}</span>
                                </div>
                                <span className="text-xs text-muted-foreground">
                                    Catálogo: {currencyFormatter.format(tariff.value)}
                                </span>
                            </div>

                            {isAssigned && (
                                <div className="flex items-end gap-2 pl-6">
                                    <div className="grid flex-1 gap-1">
                                        <Label htmlFor={`negotiated-${tariff.id}`} className="text-xs">
                                            Valor negociado
                                        </Label>
                                        <Input
                                            id={`negotiated-${tariff.id}`}
                                            type="number"
                                            min={0}
                                            step="0.01"
                                            placeholder="Usar valor de catálogo"
                                            value={draft}
                                            onChange={(e) =>
                                                setNegotiatedDrafts({
                                                    ...negotiatedDrafts,
                                                    [tariff.id]: e.target.value,
                                                })
                                            }
                                        />
                                    </div>
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        disabled={assign.isPending}
                                        onClick={() =>
                                            assign.mutate({
                                                tariffId: tariff.id,
                                                negotiatedValue: draft.trim() ? Number(draft) : null,
                                            })
                                        }
                                    >
                                        Guardar valor
                                    </Button>
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>
        </>
    );
}
