import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import type {
    Client,
    ClientTariffWithTariff,
    Tariff,
    TariffStatus,
    TreatmentWithWasteTypes,
} from '@repo/shared';
import { WASTE_REQUEST_CATALOG_CODES } from '@repo/shared';
import { toast } from 'sonner';
import { PencilIcon } from 'lucide-react';
import { apiClient, ApiError } from '../../lib/api-client';
import { useParametersForType } from '../../lib/waste-request-catalogs';
import { TARIFF_STATUS_LABEL, TARIFF_STATUS_VARIANT, tariffCurrency } from '../../lib/tariffs';
import { useDebouncedValue } from '../../hooks/use-debounced-value';
import { DEFAULT_PAGE_SIZE, PAGE_SIZE_OPTIONS } from '../../lib/page-size';
import { tariffsQueryKey } from './TariffForm';
import { treatmentsQueryKey } from './TreatmentForm';
import { CurrencyInput } from '../CurrencyInput';
import { DataTable } from '../data-table';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Checkbox } from '../ui/checkbox';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '../ui/dialog';
import { Input } from '../ui/input';
import { Skeleton } from '../ui/skeleton';

type TariffRow = {
    id: string;
    name: string;
    value: number;
    annualIncreasePercent: number;
    status: TariffStatus;
    assigned: boolean;
    negotiatedValue: number | null;
    vehicleTypeName: string | null;
    treatmentName: string | null;
};

function buildSearchText(row: TariffRow) {
    return [
        row.name,
        String(row.value),
        tariffCurrency.format(row.value),
        row.negotiatedValue != null ? tariffCurrency.format(row.negotiatedValue) : '',
        row.vehicleTypeName ?? '',
        row.treatmentName ?? '',
        TARIFF_STATUS_LABEL[row.status],
        row.assigned ? 'asignado' : 'no asignado',
    ]
        .join(' ')
        .toLowerCase();
}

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

    const vehicleTypes = useParametersForType(WASTE_REQUEST_CATALOG_CODES.vehicleType, {
        includeInactive: true,
    });
    const { data: treatments } = useQuery({
        queryKey: [...treatmentsQueryKey, 'list', { includeInactive: true, wasteTypeId: '' }],
        queryFn: () => apiClient.get<TreatmentWithWasteTypes[]>('/api/treatments?includeInactive=true'),
    });

    const assignedByTariffId = useMemo(
        () => new Map((assignments ?? []).map((assignment) => [assignment.tariffId, assignment])),
        [assignments],
    );

    const vehicleTypeNameById = useMemo(
        () => new Map((vehicleTypes.data ?? []).map((parameter) => [parameter.id, parameter.name])),
        [vehicleTypes.data],
    );

    const treatmentNameById = useMemo(
        () => new Map((treatments ?? []).map((treatment) => [treatment.id, treatment.name])),
        [treatments],
    );

    const [search, setSearch] = useState('');
    const debouncedSearch = useDebouncedValue(search);
    const [negotiatedTarget, setNegotiatedTarget] = useState<TariffRow | null>(null);
    const [negotiatedDraft, setNegotiatedDraft] = useState<number | null>(null);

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

    const saveNegotiated = useMutation({
        mutationFn: ({ tariffId, negotiatedValue }: { tariffId: string; negotiatedValue: number | null }) =>
            apiClient.post(`/api/clients/${client.id}/tariffs`, { tariffId, negotiatedValue }),
        onSuccess: async () => {
            await queryClient.invalidateQueries({ queryKey: assignmentsQueryKey });
            setNegotiatedTarget(null);
            toast.success('Valor negociado actualizado.');
        },
        onError: (error) =>
            toast.error((error as ApiError).message ?? 'No se pudo guardar el valor negociado.'),
    });

    const { mutate: assignTariff } = assign;
    const { mutate: unassignTariff } = unassign;

    const isPending = tariffsPending || assignmentsPending;
    const isMutating = assign.isPending || unassign.isPending;

    const rows = useMemo<TariffRow[]>(() => {
        return (tariffsPage?.items ?? []).map((tariff) => {
            const assignment = assignedByTariffId.get(tariff.id);
            return {
                id: tariff.id,
                name: tariff.name,
                value: tariff.value,
                annualIncreasePercent: tariff.annualIncreasePercent,
                status: tariff.status,
                assigned: !!assignment,
                negotiatedValue: assignment?.negotiatedValue ?? null,
                vehicleTypeName: tariff.vehicleTypeId
                    ? (vehicleTypeNameById.get(tariff.vehicleTypeId) ?? tariff.vehicleTypeId)
                    : null,
                treatmentName: tariff.tratamientoId
                    ? (treatmentNameById.get(tariff.tratamientoId) ?? tariff.tratamientoId)
                    : null,
            };
        });
    }, [tariffsPage, assignedByTariffId, vehicleTypeNameById, treatmentNameById]);

    const filteredRows = useMemo(() => {
        const query = debouncedSearch.trim().toLowerCase();
        if (!query) return rows;
        return rows.filter((row) => buildSearchText(row).includes(query));
    }, [rows, debouncedSearch]);

    const columns = useMemo<ColumnDef<TariffRow>[]>(
        () => [
            {
                id: 'assigned',
                accessorFn: (row) => row.assigned,
                header: 'Asignado',
                cell: ({ row }) => (
                    <Checkbox
                        checked={row.original.assigned}
                        disabled={isMutating}
                        onCheckedChange={(checked) => {
                            if (checked) {
                                assignTariff({
                                    tariffId: row.original.id,
                                    negotiatedValue: row.original.negotiatedValue,
                                });
                            } else {
                                unassignTariff(row.original.id);
                            }
                        }}
                        aria-label={`Asignar tarifa ${row.original.name}`}
                    />
                ),
            },
            {
                accessorKey: 'name',
                header: 'Servicio',
                meta: { mobile: 'title' },
                cell: ({ row }) => <span className="font-medium">{row.original.name}</span>,
            },
            {
                accessorKey: 'value',
                header: 'Valor',
                meta: { mobile: 'subtitle' },
                cell: ({ row }) => (
                    <div className="flex items-center gap-2">
                        <span>{tariffCurrency.format(row.original.value)}</span>
                        {row.original.annualIncreasePercent > 0 && (
                            <Badge variant="outline">+{row.original.annualIncreasePercent}% anual</Badge>
                        )}
                    </div>
                ),
            },
            {
                accessorKey: 'negotiatedValue',
                header: 'Valor negociado',
                sortingFn: (a, b) => {
                    const left = a.original.negotiatedValue;
                    const right = b.original.negotiatedValue;
                    if (left == null && right == null) return 0;
                    if (left == null) return 1;
                    if (right == null) return -1;
                    return left - right;
                },
                cell: ({ row }) =>
                    row.original.assigned ? (
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-8 px-2 font-normal"
                            onClick={() => {
                                setNegotiatedDraft(row.original.negotiatedValue);
                                setNegotiatedTarget(row.original);
                            }}
                        >
                            {row.original.negotiatedValue != null ? (
                                tariffCurrency.format(row.original.negotiatedValue)
                            ) : (
                                <span className="text-muted-foreground">Valor de catálogo</span>
                            )}
                            <PencilIcon className="mb-0.5 ml-0.5 text-gray-600" />
                        </Button>
                    ) : (
                        <span className="text-muted-foreground"></span>
                    ),
            },
            {
                id: 'vehicleTypeName',
                accessorFn: (row) => row.vehicleTypeName ?? '',
                header: 'Tipo de vehículo',
                cell: ({ row }) => (
                    <span className="text-muted-foreground">{row.original.vehicleTypeName ?? '—'}</span>
                ),
            },
            {
                id: 'treatmentName',
                accessorFn: (row) => row.treatmentName ?? '',
                header: 'Tratamiento',
                cell: ({ row }) => (
                    <span className="text-muted-foreground">{row.original.treatmentName ?? '—'}</span>
                ),
            },
            {
                accessorKey: 'status',
                header: 'Estado',
                cell: ({ row }) => (
                    <Badge variant={TARIFF_STATUS_VARIANT[row.original.status]}>
                        {TARIFF_STATUS_LABEL[row.original.status]}
                    </Badge>
                ),
            },
        ],
        [isMutating, assignTariff, unassignTariff],
    );

    return (
        <div className="flex h-full min-h-0 flex-col">
            <DialogHeader className="shrink-0 space-y-1.5 border-b border-border p-6 pb-4">
                <DialogTitle>Tarifas de {client.name}</DialogTitle>
                <DialogDescription>
                    Asigna las tarifas que este cliente puede seleccionar al crear una solicitud, con un
                    valor negociado opcional.
                </DialogDescription>
            </DialogHeader>

            <div className="min-h-0 flex-1 overflow-auto p-6">
                {isPending && (
                    <div className="flex flex-col gap-2">
                        <Skeleton className="h-12 w-full" />
                        <Skeleton className="h-12 w-full" />
                        <Skeleton className="h-12 w-full" />
                    </div>
                )}

                {!isPending && rows.length === 0 && (
                    <p className="py-8 text-center text-sm text-muted-foreground">
                        Todavía no hay tarifas creadas.
                    </p>
                )}

                {!isPending && rows.length > 0 && (
                    <DataTable
                        columns={columns}
                        data={filteredRows}
                        getRowId={(row) => row.id}
                        enableColumnFilters={false}
                        defaultPageSize={DEFAULT_PAGE_SIZE}
                        pageSizeOptions={PAGE_SIZE_OPTIONS}
                        toolbar={
                            <div className="w-full max-w-sm">
                                <Input
                                    id="filter-search-client-tariffs"
                                    value={search}
                                    onChange={(event) => setSearch(event.target.value)}
                                    placeholder="Buscar por servicio, valor, tratamiento…"
                                />
                            </div>
                        }
                        emptyMessage={
                            debouncedSearch.trim()
                                ? 'Ninguna tarifa coincide con la búsqueda.'
                                : 'Todavía no hay tarifas creadas.'
                        }
                    />
                )}
            </div>

            <Dialog
                open={!!negotiatedTarget}
                onOpenChange={(open) => !open && setNegotiatedTarget(null)}
            >
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Valor negociado</DialogTitle>
                        <DialogDescription>
                            {negotiatedTarget
                                ? `Valor a cobrar a ${client.name} por el servicio "${negotiatedTarget.name}". Déjalo vacío para usar el valor de catálogo.`
                                : ''}
                        </DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-1.5">
                        <CurrencyInput
                            id="negotiated-value"
                            placeholder="Usar valor de catálogo"
                            value={negotiatedDraft}
                            onValueChange={setNegotiatedDraft}
                        />
                    </div>
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => setNegotiatedTarget(null)}
                        >
                            Cancelar
                        </Button>
                        <Button
                            type="button"
                            disabled={saveNegotiated.isPending}
                            onClick={() =>
                                negotiatedTarget &&
                                saveNegotiated.mutate({
                                    tariffId: negotiatedTarget.id,
                                    negotiatedValue: negotiatedDraft,
                                })
                            }
                        >
                            {saveNegotiated.isPending ? 'Guardando…' : 'Guardar'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
