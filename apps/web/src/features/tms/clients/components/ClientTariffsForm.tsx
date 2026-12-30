import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
    Client,
    ClienteTarifaResiduoWithTarifa,
    ClienteTarifaVehiculoWithTarifa,
    TarifaResiduo,
    TarifaVehiculo,
} from '@repo/shared';
import { toast } from 'sonner';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { apiClient, ApiError } from '../../../../lib/api-client';
import { formatDateOnly } from '../../../../lib/date-only';
import { useBusinessTerms } from '../../../../lib/business-terms';
import {
    TARIFF_STATUS_LABEL,
    TARIFF_STATUS_CLASS,
    clienteTarifasResiduoQueryKey,
    clienteTarifasVehiculoQueryKey,
    tariffCurrency,
    tarifasResiduoQueryKey,
    tarifasVehiculoQueryKey,
    type TarifasPage,
} from '../../../../lib/tariffs';
import { CurrencyInput } from '../../../../components/CurrencyInput';
import { Badge } from '../../../../components/ui/badge';
import { Button } from '../../../../components/ui/button';
import { DatePicker } from '../../../../components/ui/date-picker';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../../../components/ui/dialog';
import { Label } from '../../../../components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../../components/ui/select';
import { Skeleton } from '../../../../components/ui/skeleton';

type AssignmentLike = {
    id: string;
    tarifaId: string;
    name: string;
    detail: string;
    value: number;
    status: TarifaResiduo['status'];
    negotiatedValue: number | null;
    validFrom: string | null;
    validUntil: string | null;
};

type CatalogOption = { id: string; name: string; detail: string; value: number };

type SectionConfig = {
    title: string;
    description: string;
    valueLabel: string;
    basePath: string;
    idField: 'tarifaResiduoId' | 'tarifaVehiculoId';
    assignmentsKey: readonly unknown[];
    catalogKey: readonly unknown[];
    loadAssignments: () => Promise<AssignmentLike[]>;
    loadCatalog: () => Promise<CatalogOption[]>;
};

type Draft = {
    tarifaId: string;
    negotiatedValue: number | null;
    validFrom: string | null;
    validUntil: string | null;
};

const emptyDraft: Draft = { tarifaId: '', negotiatedValue: null, validFrom: null, validUntil: null };

function dateOnly(value: string | null) {
    return value ? value.slice(0, 10) : null;
}

function residuoDetail(tarifa: TarifaResiduo) {
    return [tarifa.wasteType?.name, tarifa.tratamiento?.name, tarifa.measurementUnit?.name]
        .filter(Boolean)
        .join(' · ');
}

function useResiduoConfig(clientId: string): SectionConfig {
    const terms = useBusinessTerms();
    return useMemo(
        () => ({
            title: terms.itemTariffsTitle,
            description: terms.itemTariffsDescription,
            valueLabel: 'Valor por unidad',
            basePath: `/api/clients/${clientId}/tariffs/items`,
            idField: 'tarifaResiduoId',
            assignmentsKey: clienteTarifasResiduoQueryKey(clientId),
            catalogKey: tarifasResiduoQueryKey,
            loadAssignments: async () => {
                const rows = await apiClient.get<ClienteTarifaResiduoWithTarifa[]>(
                    `/api/clients/${clientId}/tariffs/items`,
                );
                return rows.map((row) => ({
                    id: row.id,
                    tarifaId: row.tarifaResiduoId,
                    name: row.tarifaResiduo.name,
                    detail: residuoDetail(row.tarifaResiduo),
                    value: row.tarifaResiduo.value,
                    status: row.tarifaResiduo.status,
                    negotiatedValue: row.negotiatedValue,
                    validFrom: row.validFrom,
                    validUntil: row.validUntil,
                }));
            },
            loadCatalog: async () => {
                const page = await apiClient.get<TarifasPage<TarifaResiduo>>('/api/tariffs/items');
                return page.items
                    .filter((tarifa) => tarifa.status === 'ACTIVA')
                    .map((tarifa) => ({
                        id: tarifa.id,
                        name: tarifa.name,
                        detail: residuoDetail(tarifa),
                        value: tarifa.value,
                    }));
            },
        }),
        [clientId, terms.itemTariffsTitle, terms.itemTariffsDescription],
    );
}

function useVehiculoConfig(clientId: string): SectionConfig {
    return useMemo(
        () => ({
            title: 'Tarifas de vehículo',
            description: 'Valor por viaje según el tipo de vehículo.',
            valueLabel: 'Valor por viaje',
            basePath: `/api/clients/${clientId}/tariffs/vehicles`,
            idField: 'tarifaVehiculoId',
            assignmentsKey: clienteTarifasVehiculoQueryKey(clientId),
            catalogKey: tarifasVehiculoQueryKey,
            loadAssignments: async () => {
                const rows = await apiClient.get<ClienteTarifaVehiculoWithTarifa[]>(
                    `/api/clients/${clientId}/tariffs/vehicles`,
                );
                return rows.map((row) => ({
                    id: row.id,
                    tarifaId: row.tarifaVehiculoId,
                    name: row.tarifaVehiculo.name,
                    detail: row.tarifaVehiculo.vehicleType?.name ?? '',
                    value: row.tarifaVehiculo.value,
                    status: row.tarifaVehiculo.status,
                    negotiatedValue: row.negotiatedValue,
                    validFrom: row.validFrom,
                    validUntil: row.validUntil,
                }));
            },
            loadCatalog: async () => {
                const page = await apiClient.get<TarifasPage<TarifaVehiculo>>('/api/tariffs/vehicles');
                return page.items
                    .filter((tarifa) => tarifa.status === 'ACTIVA')
                    .map((tarifa) => ({
                        id: tarifa.id,
                        name: tarifa.name,
                        detail: tarifa.vehicleType?.name ?? '',
                        value: tarifa.value,
                    }));
            },
        }),
        [clientId],
    );
}

function vigencia(validFrom: string | null, validUntil: string | null) {
    if (!validFrom && !validUntil) return 'Sin vigencia definida';
    if (validFrom && validUntil) return `${formatDateOnly(validFrom)} – ${formatDateOnly(validUntil)}`;
    if (validFrom) return `Desde ${formatDateOnly(validFrom)}`;
    return `Hasta ${formatDateOnly(validUntil as string)}`;
}

function AssignmentsSection({ client, config }: { client: Client; config: SectionConfig }) {
    const queryClient = useQueryClient();
    const [draft, setDraft] = useState<Draft | null>(null);
    const [editingId, setEditingId] = useState<string | null>(null);

    const assignments = useQuery({
        queryKey: config.assignmentsKey,
        queryFn: config.loadAssignments,
    });
    const catalog = useQuery({
        queryKey: [...config.catalogKey, 'assignable'],
        queryFn: config.loadCatalog,
    });

    const assignedIds = useMemo(
        () => new Set((assignments.data ?? []).map((assignment) => assignment.tarifaId)),
        [assignments.data],
    );
    const available = useMemo(
        () => (catalog.data ?? []).filter((option) => !assignedIds.has(option.id)),
        [catalog.data, assignedIds],
    );
    const selectedOption = catalog.data?.find((option) => option.id === draft?.tarifaId);

    const save = useMutation({
        mutationFn: (values: Draft) =>
            apiClient.post(config.basePath, {
                [config.idField]: values.tarifaId,
                negotiatedValue: values.negotiatedValue,
                validFrom: values.validFrom,
                validUntil: values.validUntil,
            }),
        onSuccess: async () => {
            await queryClient.invalidateQueries({ queryKey: config.assignmentsKey });
            toast.success(editingId ? 'Asignación actualizada.' : 'Tarifa asignada.');
            setDraft(null);
            setEditingId(null);
        },
        onError: (error) => toast.error((error as ApiError).message ?? 'No se pudo guardar la asignación.'),
    });

    const unassign = useMutation({
        mutationFn: (tarifaId: string) => apiClient.delete(`${config.basePath}/${tarifaId}`),
        onSuccess: async () => {
            await queryClient.invalidateQueries({ queryKey: config.assignmentsKey });
            toast.success('Tarifa desasignada.');
        },
        onError: (error) => toast.error((error as ApiError).message ?? 'No se pudo desasignar la tarifa.'),
    });

    const rows = assignments.data ?? [];

    function startAssign() {
        setEditingId(null);
        setDraft(emptyDraft);
    }

    function startEdit(row: AssignmentLike) {
        setEditingId(row.id);
        setDraft({
            tarifaId: row.tarifaId,
            negotiatedValue: row.negotiatedValue,
            validFrom: dateOnly(row.validFrom),
            validUntil: dateOnly(row.validUntil),
        });
    }

    const editingRow = rows.find((row) => row.id === editingId);
    const draftName = editingRow?.name ?? selectedOption?.name;
    const catalogValue = editingRow?.value ?? selectedOption?.value;

    return (
        <section className="flex flex-col gap-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                    <h3 className="text-base font-semibold text-foreground">{config.title}</h3>
                    <p className="text-sm text-muted-foreground">{config.description}</p>
                </div>
                <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={available.length === 0}
                    onClick={startAssign}
                >
                    <Plus />
                    Asignar
                </Button>
            </div>

            {assignments.isPending && (
                <div className="flex flex-col gap-2">
                    <Skeleton className="h-12 w-full" />
                    <Skeleton className="h-12 w-full" />
                </div>
            )}

            {!assignments.isPending && rows.length === 0 && (
                <p className="rounded-md border border-dashed border-border py-6 text-center text-sm text-muted-foreground">
                    Este cliente no tiene tarifas asignadas.
                </p>
            )}

            {rows.length > 0 && (
                <ul className="flex flex-col divide-y divide-border rounded-md border border-border">
                    {rows.map((row) => (
                        <li key={row.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
                            <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="font-medium">{row.name}</span>
                                    <Badge variant="outline" className={TARIFF_STATUS_CLASS[row.status]}>
                                        {TARIFF_STATUS_LABEL[row.status]}
                                    </Badge>
                                </div>
                                {row.detail && <p className="text-sm text-muted-foreground">{row.detail}</p>}
                                <p className="text-sm text-muted-foreground">
                                    {vigencia(row.validFrom, row.validUntil)}
                                </p>
                            </div>
                            <div className="flex items-center gap-3">
                                <div className="text-right">
                                    <p className="font-medium">
                                        {tariffCurrency.format(row.negotiatedValue ?? row.value)}
                                    </p>
                                    <p className="text-xs text-muted-foreground">
                                        {row.negotiatedValue != null
                                            ? `Negociado (catálogo ${tariffCurrency.format(row.value)})`
                                            : 'Valor de catálogo'}
                                    </p>
                                </div>
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    aria-label={`Editar ${row.name}`}
                                    onClick={() => startEdit(row)}
                                >
                                    <Pencil />
                                </Button>
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    aria-label={`Quitar ${row.name}`}
                                    disabled={unassign.isPending}
                                    onClick={() => unassign.mutate(row.tarifaId)}
                                >
                                    <Trash2 />
                                </Button>
                            </div>
                        </li>
                    ))}
                </ul>
            )}

            <Dialog
                open={!!draft}
                onOpenChange={(open) => {
                    if (!open) {
                        setDraft(null);
                        setEditingId(null);
                    }
                }}
            >
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>{editingId ? 'Editar asignación' : 'Asignar tarifa'}</DialogTitle>
                        <DialogDescription>
                            {`Condiciones de ${config.title.toLowerCase()} para ${client.name}. Deja el valor vacío para usar el de catálogo.`}
                        </DialogDescription>
                    </DialogHeader>
                    {draft && (
                        <div className="grid gap-4">
                            <div className="grid gap-2">
                                <Label htmlFor={`${config.idField}-select`}>Tarifa</Label>
                                {editingId ? (
                                    <p className="text-sm font-medium">{draftName}</p>
                                ) : (
                                    <Select
                                        value={draft.tarifaId || undefined}
                                        onValueChange={(value) => setDraft({ ...draft, tarifaId: value })}
                                    >
                                        <SelectTrigger id={`${config.idField}-select`} className="w-full">
                                            <SelectValue placeholder="Selecciona una tarifa" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {available.map((option) => (
                                                <SelectItem key={option.id} value={option.id}>
                                                    {option.name}
                                                    {option.detail ? ` — ${option.detail}` : ''}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                )}
                                {catalogValue != null && (
                                    <p className="text-xs text-muted-foreground">
                                        {`Valor de catálogo: ${tariffCurrency.format(catalogValue)}`}
                                    </p>
                                )}
                            </div>
                            <div className="grid gap-2">
                                <Label htmlFor={`${config.idField}-negotiated`}>
                                    {`${config.valueLabel} negociado`}
                                </Label>
                                <CurrencyInput
                                    id={`${config.idField}-negotiated`}
                                    placeholder="Usar valor de catálogo"
                                    value={draft.negotiatedValue}
                                    onValueChange={(value) => setDraft({ ...draft, negotiatedValue: value })}
                                />
                            </div>
                            <div className="grid gap-4 sm:grid-cols-2">
                                <div className="grid gap-2">
                                    <Label htmlFor={`${config.idField}-from`}>Vigente desde</Label>
                                    <DatePicker
                                        id={`${config.idField}-from`}
                                        value={draft.validFrom}
                                        onChange={(value) => setDraft({ ...draft, validFrom: value })}
                                        placeholder="Sin fecha"
                                    />
                                </div>
                                <div className="grid gap-2">
                                    <Label htmlFor={`${config.idField}-until`}>Vigente hasta</Label>
                                    <DatePicker
                                        id={`${config.idField}-until`}
                                        value={draft.validUntil}
                                        onChange={(value) => setDraft({ ...draft, validUntil: value })}
                                        placeholder="Sin fecha"
                                    />
                                </div>
                            </div>
                        </div>
                    )}
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => {
                                setDraft(null);
                                setEditingId(null);
                            }}
                        >
                            Cancelar
                        </Button>
                        <Button
                            type="button"
                            disabled={save.isPending || !draft?.tarifaId}
                            onClick={() => draft && save.mutate(draft)}
                        >
                            {save.isPending ? 'Guardando…' : 'Guardar'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </section>
    );
}

export function ClientTariffsForm({ client }: { client: Client }) {
    const residuoConfig = useResiduoConfig(client.id);
    const vehiculoConfig = useVehiculoConfig(client.id);

    return (
        <div className="flex h-full min-h-0 flex-col">
            <DialogHeader className="shrink-0 space-y-1.5 border-b border-border p-6 pb-4">
                <DialogTitle>Tarifas de {client.name}</DialogTitle>
                <DialogDescription>
                    Asigna las tarifas que este cliente puede seleccionar al crear una solicitud, con valor
                    negociado y vigencia opcionales.
                </DialogDescription>
            </DialogHeader>

            <div className="flex min-h-0 flex-1 flex-col gap-8 overflow-auto p-6">
                <AssignmentsSection client={client} config={residuoConfig} />
                <AssignmentsSection client={client} config={vehiculoConfig} />
            </div>
        </div>
    );
}
