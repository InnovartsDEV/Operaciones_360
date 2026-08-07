import { useMemo, useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef, FilterFn, Row } from '@tanstack/react-table';
import type { Client, Member } from '@repo/shared';
import { Plus, Pencil, Trash2, AlertCircle, Tag } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../lib/api-client';
import { requirePermission } from '../lib/route-guards';
import { usePermissions } from '../lib/permissions';
import { AppLayout } from '../components/AppLayout';
import { DataTable } from '../components/data-table';
import { ClientForm, clientsQueryKey } from '../components/forms/ClientForm';
import { ClientTariffsForm } from '../components/forms/ClientTariffsForm';
import { Button } from '../components/ui/button';
import { Badge } from '../components/ui/badge';
import { Skeleton } from '../components/ui/skeleton';
import { Alert, AlertDescription } from '../components/ui/alert';
import { Dialog, DialogContent } from '../components/ui/dialog';
import { Sheet, SheetContent } from '../components/ui/sheet';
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

export const Route = createFileRoute('/clients')({
    beforeLoad: async ({ context }) => {
        await requirePermission(context.queryClient, 'client');
    },
    component: ClientsPage,
});

type ClientsResponse = { items: Client[]; total: number };

const UNASSIGNED_MEMBER_FILTER_VALUE = '__unassigned__';
const ACTIVE_FILTER_OPTIONS = [
    { label: 'Activo', value: 'Activo' },
    { label: 'Inactivo', value: 'Inactivo' },
];

function ClientsPage() {
    const queryClient = useQueryClient();
    const { can } = usePermissions();

    const {
        data,
        isPending,
        error,
    } = useQuery({
        queryKey: clientsQueryKey,
        queryFn: () => apiClient.get<ClientsResponse>('/api/clients'),
    });

    const clients = data?.items;
    const total = data?.total ?? 0;

    const { data: members } = useQuery({
        queryKey: ['members'],
        queryFn: () => apiClient.get<Member[]>('/api/members'),
    });

    const memberNameById = useMemo(
        () => new Map((members ?? []).map((member) => [member.id, member.user.name])),
        [members],
    );

    const memberFilterOptions = useMemo(
        () => [
            { label: 'Sin asignar', value: UNASSIGNED_MEMBER_FILTER_VALUE },
            ...(members ?? []).map((member) => ({ label: member.user.name, value: member.id })),
        ],
        [members],
    );

    // Deriva las opciones de las cartera realmente presentes en los datos —
    // creditStatus es un texto libre (viene de SIESA), no un enum fijo.
    const creditStatusFilterOptions = useMemo(() => {
        const values = new Set<string>();
        for (const client of clients ?? []) {
            if (client.creditStatus) values.add(client.creditStatus);
        }
        return [...values].sort().map((value) => ({ label: value, value }));
    }, [clients]);

    const [editingClient, setEditingClient] = useState<Client | null>(null);
    const [showForm, setShowForm] = useState(false);
    const [deleteTarget, setDeleteTarget] = useState<Client | null>(null);
    const [tariffsTarget, setTariffsTarget] = useState<Client | null>(null);

    function startCreate() {
        setEditingClient(null);
        setShowForm(true);
    }

    function startEdit(client: Client) {
        setEditingClient(client);
        setShowForm(true);
    }

    const remove = useMutation({
        mutationFn: (id: string) => apiClient.delete<Client>(`/api/clients/${id}`),
        onSuccess: async () => {
            setDeleteTarget(null);
            toast.success('Cliente eliminado.');
            await queryClient.invalidateQueries({ queryKey: clientsQueryKey });
        },
    });

    const toggleActive = useMutation({
        mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
            apiClient.patch<Client>(`/api/clients/${id}/active`, { isActive }),
        onSuccess: async () => {
            await queryClient.invalidateQueries({ queryKey: clientsQueryKey });
        },
        onError: (error) => {
            toast.error((error as ApiError).message ?? 'No se pudo cambiar el estado.');
        },
    });

    const columns = useMemo<ColumnDef<Client>[]>(() => {
        const memberFilterFn: FilterFn<Client> = (row: Row<Client>, _columnId: string, filterValue: unknown) => {
            if (filterValue === UNASSIGNED_MEMBER_FILTER_VALUE) return !row.original.idAssignedMember;
            return row.original.idAssignedMember === filterValue;
        };

        return [
            {
                accessorKey: 'code',
                header: 'Código',
                cell: ({ row }) => (
                    <span className="font-mono text-xs">{row.original.code}</span>
                ),
                meta: { filterPlaceholder: 'Filtrar código…' },
            },
            {
                accessorKey: 'document',
                header: 'Documento',
                cell: ({ row }) => (
                    <span
                        className="block max-w-[160px] truncate font-mono text-xs"
                        title={row.original.document}
                    >
                        {row.original.document}
                    </span>
                ),
                meta: { filterPlaceholder: 'Filtrar documento…' },
            },
            {
                accessorKey: 'name',
                header: 'Nombre',
                cell: ({ row }) => (
                    <span className="block max-w-[220px] truncate" title={row.original.name}>
                        {row.original.name}
                    </span>
                ),
                meta: { filterPlaceholder: 'Filtrar nombre…' },
            },
            {
                accessorKey: 'idAssignedMember',
                header: 'Miembro asignado',
                cell: ({ row }) => {
                    const name = row.original.idAssignedMember
                        ? (memberNameById.get(row.original.idAssignedMember) ?? '—')
                        : '—';
                    return (
                        <span
                            className="block max-w-[180px] truncate text-muted-foreground"
                            title={name}
                        >
                            {name}
                        </span>
                    );
                },
                filterFn: memberFilterFn,
                meta: {
                    filterType: 'select',
                    filterPlaceholder: 'Todos',
                    filterOptions: memberFilterOptions,
                },
            },
            {
                accessorKey: 'creditStatus',
                header: 'Estado de cartera',
                cell: ({ row }) => (
                    <span className="text-muted-foreground">{row.original.creditStatus}</span>
                ),
                filterFn: (row, _columnId, value: string) => row.original.creditStatus === value,
                meta: {
                    filterType: 'select',
                    filterPlaceholder: 'Todos',
                    filterOptions: creditStatusFilterOptions,
                },
            },
            {
                accessorKey: 'isActive',
                header: 'Estado',
                cell: ({ row }) =>
                    can('client', 'toggleActive') ? (
                        <Badge variant={row.original.isActive ? 'default' : 'outline'} asChild>
                            <button
                                type="button"
                                disabled={toggleActive.isPending}
                                onClick={() =>
                                    toggleActive.mutate({
                                        id: row.original.id,
                                        isActive: !row.original.isActive,
                                    })
                                }
                            >
                                {row.original.isActive ? 'Activo' : 'Inactivo'}
                            </button>
                        </Badge>
                    ) : (
                        <Badge variant={row.original.isActive ? 'default' : 'outline'}>
                            {row.original.isActive ? 'Activo' : 'Inactivo'}
                        </Badge>
                    ),
                filterFn: (row, _columnId, value: string) => {
                    const label = row.original.isActive ? 'Activo' : 'Inactivo';
                    return label === value;
                },
                meta: {
                    filterType: 'select',
                    filterPlaceholder: 'Todos',
                    filterOptions: ACTIVE_FILTER_OPTIONS,
                },
            },
            {
                id: 'actions',
                header: () => <span className="sr-only">Acciones</span>,
                cell: ({ row }) => (
                    <div className="flex items-center justify-end gap-1">
                        {can('tariff', 'assign') && (
                            <Button
                                variant="ghost"
                                size="icon-sm"
                                onClick={() => setTariffsTarget(row.original)}
                            >
                                <Tag />
                                <span className="sr-only">Tarifas</span>
                            </Button>
                        )}
                        {can('client', 'update') && (
                            <Button
                                variant="ghost"
                                size="icon-sm"
                                onClick={() => startEdit(row.original)}
                            >
                                <Pencil />
                                <span className="sr-only">Editar</span>
                            </Button>
                        )}
                        {can('client', 'delete') && (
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
    }, [can, memberNameById, memberFilterOptions, creditStatusFilterOptions, toggleActive]);

    return (
        <AppLayout breadcrumbs={[{ label: 'Inicio', to: '/organizations' }, { label: 'Clientes' }]}>
            <div className="flex items-center justify-between">
                <h1 className="text-2xl font-semibold text-foreground">Clientes</h1>
                {can('client', 'create') && (
                    <Button onClick={startCreate}>
                        <Plus />
                        Crear cliente
                    </Button>
                )}
            </div>

            <Dialog open={showForm} onOpenChange={setShowForm}>
                <DialogContent className="sm:max-w-lg">
                    <ClientForm
                        client={editingClient ?? undefined}
                        members={members}
                        onDone={() => setShowForm(false)}
                    />
                </DialogContent>
            </Dialog>

            {error && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {(error as ApiError).message ?? 'No se pudieron cargar los clientes.'}
                    </AlertDescription>
                </Alert>
            )}

            {isPending && (
                <div className="flex flex-col gap-2">
                    <Skeleton className="h-10 w-full" />
                    <Skeleton className="h-10 w-full" />
                    <Skeleton className="h-10 w-full" />
                </div>
            )}

            {!isPending && (!clients || clients.length === 0) && (
                <p className="py-8 text-center text-sm text-muted-foreground">
                    Todavía no hay clientes.
                </p>
            )}

            {!!clients?.length && (
                <DataTable
                    columns={columns}
                    data={clients}
                    emptyMessage={`Ningún cliente coincide con los filtros (${total} en total).`}
                />
            )}

            <Sheet open={!!tariffsTarget} onOpenChange={(open) => !open && setTariffsTarget(null)}>
                <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
                    {tariffsTarget && <ClientTariffsForm client={tariffsTarget} />}
                </SheetContent>
            </Sheet>

            <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>¿Eliminar {deleteTarget?.name}?</AlertDialogTitle>
                        <AlertDialogDescription>Esta acción no se puede deshacer.</AlertDialogDescription>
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
