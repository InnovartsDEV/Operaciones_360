import { statusBadgeClass } from '@/lib/tone-colors';
import { EmptyState } from '@/components/empty-state';
import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import type { TreatmentWithWasteTypes } from '@repo/shared';
import { Plus, Pencil, Trash2, AlertCircle, ArrowRight } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../../../../lib/api-client';
import { usePermissions } from '../../../../lib/permissions';
import { AppLayout } from '../../../../components/AppLayout';
import { DataTable } from '../../../../components/data-table';
import { TreatmentForm } from '../components/TreatmentForm';
import { treatmentsQueryKey } from '../../../../lib/treatment-query-keys';
import { Button } from '../../../../components/ui/button';
import { Badge } from '../../../../components/ui/badge';
import { Label } from '../../../../components/ui/label';
import { Tooltip, TooltipContent, TooltipTrigger } from '../../../../components/ui/tooltip';
import { WasteTypeSelect } from '../../../tms/items/components/WasteTypeSelect';
import { Skeleton } from '../../../../components/ui/skeleton';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { ResponsiveDialog, ResponsiveDialogContent } from '@/components/responsive-dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '../../../../components/ui/alert-dialog';
import { OfflineOrSkeleton } from '../../../../components/pwa/OfflineOrSkeleton';
import { RowActions } from '../../../../components/row-actions';
import { useOnlineStatus } from '../../../../hooks/use-online-status';

const MAX_VISIBLE_LINKS = 3;

function WasteTypeLink({ link }: { link: TreatmentWithWasteTypes['wasteTypes'][number] }) {
    return (
        <span className="flex min-w-0 items-center gap-1.5">
            <Badge
                variant="outline"
                className="min-w-0 max-w-44 bg-muted font-normal"
                title={link.wasteType.name}
            >
                <span className="block truncate">{link.wasteType.name}</span>
            </Badge>
            <ArrowRight className="size-3 shrink-0 text-muted-foreground" aria-hidden />
            {link.disposalSite ? (
                <Badge
                    variant="outline"
                    className="min-w-0 max-w-40 font-normal"
                    title={link.disposalSite.name}
                >
                    <span className="block truncate">{link.disposalSite.name}</span>
                </Badge>
            ) : (
                <Badge
                    variant="outline"
                    className="shrink-0 border-amber-500/35 bg-amber-500/15 font-normal text-amber-700 dark:border-amber-400/35 dark:bg-amber-400/15 dark:text-amber-300"
                >
                    Sin celda
                </Badge>
            )}
        </span>
    );
}

function WasteTypeLinks({ links }: { links: TreatmentWithWasteTypes['wasteTypes'] }) {
    if (links.length === 0) {
        return <span className="text-muted-foreground">—</span>;
    }
    const visible = links.slice(0, MAX_VISIBLE_LINKS);
    const hidden = links.slice(MAX_VISIBLE_LINKS);
    return (
        <div className="flex w-full min-w-0 max-w-[23rem] flex-col items-start gap-1.5">
            {visible.map((link) => (
                <WasteTypeLink key={link.wasteTypeId} link={link} />
            ))}
            {hidden.length > 0 && (
                <Tooltip>
                    <TooltipTrigger asChild>
                        <button type="button" className="text-xs text-muted-foreground hover:text-foreground">
                            +{hidden.length} más
                        </button>
                    </TooltipTrigger>
                    <TooltipContent className="flex flex-col gap-1">
                        {hidden.map((link) => (
                            <span key={link.wasteTypeId}>
                                {link.wasteType.name} → {link.disposalSite?.name ?? 'Sin celda'}
                            </span>
                        ))}
                    </TooltipContent>
                </Tooltip>
            )}
        </div>
    );
}

export function TreatmentsPage() {
    const queryClient = useQueryClient();
    const { can } = usePermissions();
    const isOnline = useOnlineStatus();

    const [wasteTypeFilter, setWasteTypeFilter] = useState('');

    const { data: treatments, isPending, error } = useQuery({
        queryKey: [...treatmentsQueryKey, 'list', { includeInactive: true, wasteTypeId: wasteTypeFilter }],
        queryFn: () => {
            const params = new URLSearchParams({ includeInactive: 'true' });
            if (wasteTypeFilter) params.set('wasteTypeId', wasteTypeFilter);
            return apiClient.get<TreatmentWithWasteTypes[]>(`/api/treatments?${params.toString()}`);
        },
    });

    const [editingTreatment, setEditingTreatment] = useState<TreatmentWithWasteTypes | null>(null);
    const [showForm, setShowForm] = useState(false);
    const [deleteTarget, setDeleteTarget] = useState<TreatmentWithWasteTypes | null>(null);

    function startCreate() {
        setEditingTreatment(null);
        setShowForm(true);
    }

    function startEdit(treatment: TreatmentWithWasteTypes) {
        setEditingTreatment(treatment);
        setShowForm(true);
    }

    const remove = useMutation({
        mutationFn: (id: string) => apiClient.delete<TreatmentWithWasteTypes>(`/api/treatments/${id}`),
        onSuccess: async () => {
            setDeleteTarget(null);
            toast.success('Tratamiento eliminado.');
            await queryClient.invalidateQueries({ queryKey: treatmentsQueryKey });
        },
    });

    const toggleActive = useMutation({
        mutationFn: ({ id, active }: { id: string; active: boolean }) =>
            apiClient.patch<TreatmentWithWasteTypes>(`/api/treatments/${id}/active`, { active }),
        onSuccess: async () => {
            await queryClient.invalidateQueries({ queryKey: treatmentsQueryKey });
        },
        onError: (error) => {
            toast.error((error as ApiError).message ?? 'No se pudo cambiar el estado.');
        },
    });

    const columns = useMemo<ColumnDef<TreatmentWithWasteTypes>[]>(() => {
        return [
            {
                accessorKey: 'code',
                header: 'Código',
                meta: { mobile: 'subtitle' },
                cell: ({ row }) => (
                    <span className="block max-w-32 truncate font-mono text-xs" title={row.original.code}>
                        {row.original.code}
                    </span>
                ),
            },
            {
                accessorKey: 'name',
                header: 'Nombre',
                meta: { mobile: 'title' },
                cell: ({ row }) => (
                    <span className="block max-w-48 truncate font-medium" title={row.original.name}>
                        {row.original.name}
                    </span>
                ),
            },
            {
                id: 'wasteTypes',
                header: 'Residuos y celdas',
                cell: ({ row }) => <WasteTypeLinks links={row.original.wasteTypes} />,
            },
            {
                accessorKey: 'description',
                header: 'Descripción',
                cell: ({ row }) => (
                    <span className="block max-w-48 truncate text-muted-foreground" title={row.original.description ?? ''}>
                        {row.original.description ?? '—'}
                    </span>
                ),
            },
            {
                accessorKey: 'active',
                header: 'Estado',
                cell: ({ row }) => {
                    const treatment = row.original;
                    return can('treatment', 'toggleActive') ? (
                        <Badge variant="outline" className={statusBadgeClass(treatment.active)} asChild>
                            <button
                                type="button"
                                disabled={toggleActive.isPending}
                                onClick={() =>
                                    toggleActive.mutate({ id: treatment.id, active: !treatment.active })
                                }
                            >
                                {treatment.active ? 'Activo' : 'Inactivo'}
                            </button>
                        </Badge>
                    ) : (
                        <Badge variant="outline" className={statusBadgeClass(treatment.active)}>
                            {treatment.active ? 'Activo' : 'Inactivo'}
                        </Badge>
                    );
                },
            },
            {
                id: 'actions',
                header: () => <span className="sr-only">Acciones</span>,
                cell: ({ row }) => (
                    <RowActions
                        label="Acciones del tratamiento"
                        items={[
                            ...(can('treatment', 'update')
                                ? [
                                      {
                                          label: 'Editar',
                                          icon: Pencil,
                                          onSelect: () => startEdit(row.original),
                                      },
                                  ]
                                : []),
                            ...(can('treatment', 'delete')
                                ? [
                                      {
                                          label: 'Eliminar',
                                          icon: Trash2,
                                          destructive: true,
                                          onSelect: () => setDeleteTarget(row.original),
                                      },
                                  ]
                                : []),
                        ]}
                    />
                ),
            },
        ];
    }, [can, toggleActive]);

    return (
        <AppLayout breadcrumbs={[{ label: 'Inicio', to: '/organizations' }, { label: 'Tratamientos' }]}>
            <div className="flex flex-wrap items-center justify-between gap-4">
                <h1 className="text-2xl font-semibold text-foreground">Tratamientos</h1>
                {can('treatment', 'create') && (
                    <Button disabled={!isOnline} onClick={startCreate}>
                        <Plus />
                        Crear tratamiento
                    </Button>
                )}
            </div>

            <div className="@container w-full">
                <div className="grid gap-2 @sm:grid-cols-[minmax(0,18rem)_auto] @sm:items-end">
                    <div className="grid min-w-0 gap-2">
                        <Label htmlFor="filter-waste-type">Tipo de residuo</Label>
                        <WasteTypeSelect
                            id="filter-waste-type"
                            value={wasteTypeFilter}
                            onChange={(id) => setWasteTypeFilter(id)}
                            clearLabel="Todos los residuos"
                            placeholder="Todos los residuos"
                        />
                    </div>
                    {!isPending && !error && (
                        <p className="text-xs text-muted-foreground @sm:pb-2">
                            {treatments?.length ?? 0}{' '}
                            {(treatments?.length ?? 0) === 1 ? 'tratamiento' : 'tratamientos'}
                        </p>
                    )}
                </div>
            </div>

            <ResponsiveDialog open={showForm} onOpenChange={setShowForm}>
                <ResponsiveDialogContent size="form">
                    <TreatmentForm
                        treatment={editingTreatment ?? undefined}
                        onDone={() => setShowForm(false)}
                    />
                </ResponsiveDialogContent>
            </ResponsiveDialog>

            {error && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {(error as ApiError).message ?? 'No se pudieron cargar los tratamientos.'}
                    </AlertDescription>
                </Alert>
            )}

            {isPending && (
                <OfflineOrSkeleton>
                    <div className="flex flex-col gap-2">
                        <Skeleton className="h-10 w-full" />
                        <Skeleton className="h-10 w-full" />
                        <Skeleton className="h-10 w-full" />
                    </div>
                </OfflineOrSkeleton>
            )}

            {!isPending && (!treatments || treatments.length === 0) && (
                <EmptyState
                    title={wasteTypeFilter ? 'Sin coincidencias' : 'Todavía no hay tratamientos'}
                    description={
                        wasteTypeFilter
                            ? 'No hay tratamientos para este tipo de residuo.'
                            : 'Crea el primer tratamiento para asociarlo a residuos y celdas.'
                    }
                    action={
                        !wasteTypeFilter && can('treatment', 'create') ? (
                            <Button disabled={!isOnline} onClick={startCreate}>
                                <Plus />
                                Crear tratamiento
                            </Button>
                        ) : undefined
                    }
                />
            )}

            {!!treatments?.length && (
                <DataTable
                    columns={columns}
                    data={treatments}
                    enableColumnFilters={false}
                    emptyMessage="No hay tratamientos para mostrar."
                />
            )}

            <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>¿Eliminar {deleteTarget?.name}?</AlertDialogTitle>
                        <AlertDialogDescription>
                            Esta acción no se puede deshacer.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancelar</AlertDialogCancel>
                        <AlertDialogAction
                            disabled={remove.isPending}
                            onClick={() => deleteTarget && remove.mutate(deleteTarget.id)}
                        >
                            {remove.isPending ? 'Eliminando…' : 'Eliminar'}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </AppLayout>
    );
}
