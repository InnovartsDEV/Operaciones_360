import { useMemo, useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import type { TreatmentWithWasteTypeIds } from '@repo/shared';
import { WASTE_REQUEST_CATALOG_CODES } from '@repo/shared';
import { Plus, Pencil, Trash2, AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../lib/api-client';
import { requirePermission } from '../lib/route-guards';
import { usePermissions } from '../lib/permissions';
import { useParametersForType } from '../lib/waste-request-catalogs';
import { AppLayout } from '../components/AppLayout';
import { DataTable } from '../components/data-table';
import { TreatmentForm, treatmentsQueryKey } from '../components/forms/TreatmentForm';
import { Button } from '../components/ui/button';
import { Badge } from '../components/ui/badge';
import { Skeleton } from '../components/ui/skeleton';
import { Alert, AlertDescription } from '../components/ui/alert';
import { ResponsiveDialog, ResponsiveDialogContent } from '@/components/responsive-dialog';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '../components/ui/alert-dialog';
import { OfflineOrSkeleton } from '../components/pwa/OfflineOrSkeleton';
import { useOnlineStatus } from '../hooks/use-online-status';

export const Route = createFileRoute('/treatments')({
    beforeLoad: async ({ context }) => {
        await requirePermission(context.queryClient, 'treatment');
    },
    component: TreatmentsPage,
});

function TreatmentsPage() {
    const queryClient = useQueryClient();
    const { can } = usePermissions();
    const isOnline = useOnlineStatus();

    const { data: treatments, isPending, error } = useQuery({
        queryKey: treatmentsQueryKey,
        queryFn: () =>
            apiClient.get<TreatmentWithWasteTypeIds[]>('/api/treatments?includeInactive=true'),
    });

    const wasteTypes = useParametersForType(WASTE_REQUEST_CATALOG_CODES.wasteType);

    const [editingTreatment, setEditingTreatment] = useState<TreatmentWithWasteTypeIds | null>(null);
    const [showForm, setShowForm] = useState(false);
    const [deleteTarget, setDeleteTarget] = useState<TreatmentWithWasteTypeIds | null>(null);

    function startCreate() {
        setEditingTreatment(null);
        setShowForm(true);
    }

    function startEdit(treatment: TreatmentWithWasteTypeIds) {
        setEditingTreatment(treatment);
        setShowForm(true);
    }

    const remove = useMutation({
        mutationFn: (id: string) => apiClient.delete<TreatmentWithWasteTypeIds>(`/api/treatments/${id}`),
        onSuccess: async () => {
            setDeleteTarget(null);
            toast.success('Tratamiento eliminado.');
            await queryClient.invalidateQueries({ queryKey: treatmentsQueryKey });
        },
    });

    const toggleActive = useMutation({
        mutationFn: ({ id, active }: { id: string; active: boolean }) =>
            apiClient.patch<TreatmentWithWasteTypeIds>(`/api/treatments/${id}/active`, { active }),
        onSuccess: async () => {
            await queryClient.invalidateQueries({ queryKey: treatmentsQueryKey });
        },
        onError: (error) => {
            toast.error((error as ApiError).message ?? 'No se pudo cambiar el estado.');
        },
    });

    const columns = useMemo<ColumnDef<TreatmentWithWasteTypeIds>[]>(() => {
        const wasteTypeName = (id: string) =>
            wasteTypes.data?.find((p) => p.id === id)?.name ?? id;
        return [
            {
                accessorKey: 'code',
                header: 'Código',
                meta: { mobile: 'subtitle' },
                cell: ({ row }) => (
                    <span className="block max-w-40 truncate font-mono text-xs" title={row.original.code}>
                        {row.original.code}
                    </span>
                ),
            },
            {
                accessorKey: 'name',
                header: 'Nombre',
                meta: { mobile: 'title' },
                cell: ({ row }) => (
                    <span className="block max-w-55 truncate font-medium" title={row.original.name}>
                        {row.original.name}
                    </span>
                ),
            },
            {
                accessorKey: 'wasteTypeIds',
                header: 'Tipos de residuo',
                cell: ({ row }) => {
                    const ids = row.original.wasteTypeIds;
                    if (ids.length === 0) {
                        return <span className="text-muted-foreground">—</span>;
                    }
                    return (
                        <div className="flex max-w-64 flex-wrap gap-1">
                            {ids.map((id) => (
                                <Badge key={id} variant="secondary" className="font-normal">
                                    {wasteTypeName(id)}
                                </Badge>
                            ))}
                        </div>
                    );
                },
            },
            {
                accessorKey: 'description',
                header: 'Descripción',
                cell: ({ row }) => (
                    <span className="block max-w-60 truncate text-muted-foreground" title={row.original.description ?? ''}>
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
                        <Badge variant={treatment.active ? 'default' : 'outline'} asChild>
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
                        <Badge variant={treatment.active ? 'default' : 'outline'}>
                            {treatment.active ? 'Activo' : 'Inactivo'}
                        </Badge>
                    );
                },
            },
            {
                id: 'actions',
                header: () => <span className="sr-only">Acciones</span>,
                cell: ({ row }) => (
                    <div className="flex items-center justify-end gap-1">
                        {can('treatment', 'update') && (
                            <Button variant="ghost" size="icon-sm" onClick={() => startEdit(row.original)}>
                                <Pencil />
                                <span className="sr-only">Editar</span>
                            </Button>
                        )}
                        {can('treatment', 'delete') && (
                            <Button
                                variant="ghost"
                                size="icon-sm"
                                className="text-destructive hover:text-destructive"
                                onClick={() => setDeleteTarget(row.original)}
                            >
                                <Trash2 />
                                <span className="sr-only">Eliminar</span>
                            </Button>
                        )}
                    </div>
                ),
            },
        ];
    }, [can, toggleActive, wasteTypes.data]);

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

            <ResponsiveDialog open={showForm} onOpenChange={setShowForm}>
                <ResponsiveDialogContent className="sm:max-w-lg">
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
                <p className="py-8 text-center text-sm text-muted-foreground">
                    Todavía no hay tratamientos.
                </p>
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
