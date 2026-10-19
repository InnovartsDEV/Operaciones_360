import { useMemo, useState } from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import type { Client, Member } from '@repo/shared';
import { Plus, Pencil, AlertCircle, Tag, RefreshCw, Receipt, Send, Mail } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../lib/api-client';
import { requirePermission } from '../lib/route-guards';
import { usePermissions } from '../lib/permissions';
import { useDebouncedValue } from '../hooks/use-debounced-value';
import { AppLayout } from '../components/AppLayout';
import { DataTable } from '../components/data-table';
import { TruncatedText } from '../components/truncated-text';
import { ClientForm, clientsQueryKey } from '../components/forms/ClientForm';
import { ClientTariffsForm } from '../components/forms/ClientTariffsForm';
import { ClientAccountStatement } from '../components/ClientAccountStatement';
import { ColumnMultiFilterHeader } from '../components/column-multi-filter-header';
import { Button } from '../components/ui/button';
import { Badge } from '../components/ui/badge';
import { Skeleton } from '../components/ui/skeleton';
import { Alert, AlertDescription } from '../components/ui/alert';
import { ResponsiveDialog, ResponsiveDialogContent } from '@/components/responsive-dialog';
import { Sheet, SheetContent } from '../components/ui/sheet';
import { Dialog, DialogContent } from '../components/ui/dialog';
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
import { Input } from '../components/ui/input';
import { OfflineOrSkeleton } from '../components/pwa/OfflineOrSkeleton';
import { useOnlineStatus } from '../hooks/use-online-status';

export const Route = createFileRoute('/clients')({
    beforeLoad: async ({ context }) => {
        await requirePermission(context.queryClient, 'client');
    },
    component: ClientsPage,
});

type ClientCarteraValue = 'overdue' | 'current' | 'unverified';
type ClientListItem = Client & { cartera: ClientCarteraValue };
type ClientsResponse = { items: ClientListItem[]; total: number };
type ClientFilterFacets = {
    status: { value: 'active' | 'inactive'; count: number }[];
    cartera: { value: ClientCarteraValue; count: number }[];
    stale: boolean;
    checkedAt: string | null;
};

const CLIENTS_PAGE_SIZE = 20;
const CLIENT_FILTERS_QUERY_KEY = ['client-filters'] as const;

const CARTERA_OPTIONS: { value: ClientCarteraValue; label: string }[] = [
    { value: 'current', label: 'Al día' },
    { value: 'overdue', label: 'Vencida' },
    { value: 'unverified', label: 'Sin verificar' },
];

const STATUS_OPTIONS: { value: 'active' | 'inactive'; label: string }[] = [
    { value: 'active', label: 'Activo' },
    { value: 'inactive', label: 'Inactivo' },
];

function buildClientsPath(
    search: string,
    limit: number,
    offset: number,
    cartera: string[],
    status: string[],
) {
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    if (cartera.length) params.set('cartera', cartera.join(','));
    if (status.length) params.set('status', status.join(','));
    params.set('limit', String(limit));
    params.set('offset', String(offset));
    return `/api/clients?${params.toString()}`;
}

function ClientsPage() {
    const queryClient = useQueryClient();
    const { can } = usePermissions();
    const isOnline = useOnlineStatus();
    const [search, setSearch] = useState('');
    const debouncedSearch = useDebouncedValue(search);
    const [carteraFilter, setCarteraFilter] = useState<string[]>([]);
    const [statusFilter, setStatusFilter] = useState<string[]>([]);
    const [pagination, setPagination] = useState({ pageIndex: 0, pageSize: CLIENTS_PAGE_SIZE });

    function changeSearch(value: string) {
        setSearch(value);
        setPagination((current) => (current.pageIndex === 0 ? current : { ...current, pageIndex: 0 }));
    }

    function changeFilter(setter: (values: string[]) => void) {
        return (values: string[]) => {
            setter(values);
            setPagination((current) => (current.pageIndex === 0 ? current : { ...current, pageIndex: 0 }));
        };
    }

    const { data: facets } = useQuery({
        queryKey: [...CLIENT_FILTERS_QUERY_KEY],
        queryFn: () => apiClient.get<ClientFilterFacets>('/api/clients/filters'),
        staleTime: 60_000,
    });

    const {
        data,
        isPending,
        error,
    } = useQuery({
        queryKey: [
            ...clientsQueryKey,
            debouncedSearch,
            carteraFilter,
            statusFilter,
            pagination.pageIndex,
            pagination.pageSize,
        ],
        queryFn: () =>
            apiClient.get<ClientsResponse>(
                buildClientsPath(
                    debouncedSearch,
                    pagination.pageSize,
                    pagination.pageIndex * pagination.pageSize,
                    carteraFilter,
                    statusFilter,
                ),
            ),
        placeholderData: keepPreviousData,
    });

    const clients = data?.items;
    const total = data?.total ?? 0;
    const hasActiveFilters = carteraFilter.length > 0 || statusFilter.length > 0;

    const carteraOptions = useMemo(
        () =>
            CARTERA_OPTIONS.map((option) => ({
                ...option,
                count: facets?.cartera.find((item) => item.value === option.value)?.count ?? 0,
            })),
        [facets],
    );

    const statusOptions = useMemo(
        () =>
            STATUS_OPTIONS.map((option) => ({
                ...option,
                count: facets?.status.find((item) => item.value === option.value)?.count ?? 0,
            })),
        [facets],
    );

    const { data: members } = useQuery({
        queryKey: ['members'],
        queryFn: () => apiClient.get<Member[]>('/api/members'),
    });

    const memberNameById = useMemo(
        () => new Map((members ?? []).map((member) => [member.id, member.user.name])),
        [members],
    );

    const [editingClient, setEditingClient] = useState<Client | null>(null);
    const [showForm, setShowForm] = useState(false);
    const [deleteTarget, setDeleteTarget] = useState<Client | null>(null);
    const [tariffsTarget, setTariffsTarget] = useState<Client | null>(null);
    const [accountStatementTarget, setAccountStatementTarget] = useState<Client | null>(null);
    const [inviteTarget, setInviteTarget] = useState<Client | null>(null);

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

    const syncSiesa = useMutation({
        mutationFn: () => apiClient.get<Client[]>('/api/siesa/clients/sync'),
        onSuccess: async (synced) => {
            toast.success(`Sincronizados ${synced.length} clientes desde Siesa.`);
            await Promise.all([
                queryClient.invalidateQueries({ queryKey: clientsQueryKey }),
                queryClient.invalidateQueries({ queryKey: CLIENT_FILTERS_QUERY_KEY }),
            ]);
        },
        onError: (error) => {
            toast.error((error as ApiError).message ?? 'No se pudo sincronizar con Siesa.');
        },
    });

    const invitePortal = useMutation({
        mutationFn: (id: string) => apiClient.post<void>(`/api/clients/${id}/portal-access`, {}),
        onSuccess: () => {
            toast.success('Acceso al portal enviado.');
            setInviteTarget(null);
        },
        onError: (error) => {
            toast.error((error as ApiError).message ?? 'No se pudo enviar el acceso al portal.');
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

    const columns = useMemo<ColumnDef<ClientListItem>[]>(() => {
        return [
            {
                accessorKey: 'code',
                header: 'Código',
                meta: { mobile: 'subtitle' },
                cell: ({ row }) => (
                    <TruncatedText
                        value={row.original.code}
                        width="max-w-40"
                        className="font-mono text-xs"
                    />
                ),
            },
            {
                accessorKey: 'document',
                header: 'Documento',
                cell: ({ row }) => (
                    <TruncatedText
                        value={row.original.document}
                        width="max-w-40"
                        className="font-mono text-xs"
                    />
                ),
            },
            {
                accessorKey: 'name',
                header: 'Nombre',
                meta: { mobile: 'title' },
                cell: ({ row }) => (
                    <TruncatedText value={row.original.name} width="max-w-55" />
                ),
            },
            {
                accessorKey: 'idAssignedMember',
                header: 'Miembro asignado',
                cell: ({ row }) => {
                    const name = row.original.idAssignedMember
                        ? (memberNameById.get(row.original.idAssignedMember) ?? '—')
                        : '—';
                    return (
                        <TruncatedText
                            value={name}
                            width="max-w-45"
                            className="text-muted-foreground"
                        />
                    );
                },
            },
            {
                id: 'cartera',
                header: () => (
                    <ColumnMultiFilterHeader
                        label="Cartera"
                        options={carteraOptions}
                        selected={carteraFilter}
                        onChange={changeFilter(setCarteraFilter)}
                    />
                ),
                meta: { mobileLabel: 'Cartera' },
                enableSorting: false,
                cell: ({ row }) => {
                    const cartera = row.original.cartera;
                    if (cartera === 'overdue') {
                        return <Badge variant="destructive">Vencida</Badge>;
                    }
                    if (cartera === 'unverified') {
                        return <Badge variant="outline">Sin verificar</Badge>;
                    }
                    return <Badge variant="secondary">Al día</Badge>;
                },
            },
            {
                accessorKey: 'isActive',
                header: () => (
                    <ColumnMultiFilterHeader
                        label="Estado"
                        options={statusOptions}
                        selected={statusFilter}
                        onChange={changeFilter(setStatusFilter)}
                    />
                ),
                meta: { mobileLabel: 'Estado' },
                enableSorting: false,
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
            },
            {
                id: 'actions',
                header: () => <span className="sr-only">Acciones</span>,
                cell: ({ row }) => (
                    <div className="flex items-center justify-end gap-1">
                        {can('siesa', 'read') && (
                            <Button
                                variant="ghost"
                                size="icon-sm"
                                onClick={() => setAccountStatementTarget(row.original)}
                            >
                                <Receipt />
                                <span className="sr-only">Estado de cuenta</span>
                            </Button>
                        )}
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
                        {can('client', 'invitePortal') && row.original.email && (
                            <Button
                                variant="ghost"
                                size="icon-sm"
                                onClick={() => setInviteTarget(row.original)}
                            >
                                <Send />
                                <span className="sr-only">Dar acceso al portal</span>
                            </Button>
                        )}
                        {can('notification', 'read') && (
                            <Button variant="ghost" size="icon-sm" asChild>
                                <Link to="/notifications" search={{ clientId: row.original.id }}>
                                    <Mail />
                                    <span className="sr-only">Historial de notificaciones</span>
                                </Link>
                            </Button>
                        )}
                        {/* {can('client', 'delete') && (
                            <Button
                                variant="ghost"
                                size="icon-sm"
                                className="text-destructive hover:text-destructive"
                                onClick={() => setDeleteTarget(row.original)}
                            >
                                <Trash2 />
                                <span className="sr-only">Eliminar</span>
                            </Button>
                        )} */}
                    </div>
                ),
            },
        ];
    }, [can, memberNameById, toggleActive, carteraOptions, statusOptions, carteraFilter, statusFilter]);

    return (
        <AppLayout breadcrumbs={[{ label: 'Inicio', to: '/organizations' }, { label: 'Clientes' }]}>
            <div className="flex flex-wrap items-center justify-between gap-4">
                <h1 className="text-2xl font-semibold text-foreground">Clientes</h1>
                <div className="flex flex-wrap items-center gap-2">
                    {can('siesa', 'sync') && (
                        <Button
                            variant="outline"
                            disabled={syncSiesa.isPending}
                            onClick={() => syncSiesa.mutate()}
                        >
                            <RefreshCw className={syncSiesa.isPending ? 'animate-spin' : undefined} />
                            {syncSiesa.isPending ? 'Sincronizando…' : 'Sincronizar con Siesa'}
                        </Button>
                    )}
                    {can('client', 'create') && (
                        <Button disabled={!isOnline} onClick={startCreate}>
                            <Plus />
                            Crear cliente
                        </Button>
                    )}
                </div>
            </div>

            <div className="grid max-w-xs gap-2">
                <Input
                    id="filter-search-clients"
                    value={search}
                    onChange={(e) => changeSearch(e.target.value)}
                    placeholder="Buscar por nombre: Ej. Daniela Cárdenas"
                />
                {facets?.stale && (
                    <p className="text-xs text-muted-foreground">
                        La cartera se está actualizando; algunos clientes pueden figurar como «Sin
                        verificar».
                    </p>
                )}
            </div>

            <div className="flex flex-wrap items-center gap-4 md:hidden">
                <ColumnMultiFilterHeader
                    label="Cartera"
                    options={carteraOptions}
                    selected={carteraFilter}
                    onChange={changeFilter(setCarteraFilter)}
                />
                <ColumnMultiFilterHeader
                    label="Estado"
                    options={statusOptions}
                    selected={statusFilter}
                    onChange={changeFilter(setStatusFilter)}
                />
            </div>

            <ResponsiveDialog open={showForm} onOpenChange={setShowForm}>
                <ResponsiveDialogContent size="form" className="max-h-[85vh] overflow-y-auto">
                    <ClientForm
                        client={editingClient ?? undefined}
                        members={members}
                        onDone={() => setShowForm(false)}
                    />
                </ResponsiveDialogContent>
            </ResponsiveDialog>

            {error && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {(error as ApiError).message ?? 'No se pudieron cargar los clientes.'}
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

            {!isPending && (
                <DataTable
                    columns={columns}
                    data={clients ?? []}
                    enableColumnFilters={false}
                    manualPagination
                    rowCount={total}
                    pagination={pagination}
                    onPaginationChange={setPagination}
                    defaultPageSize={CLIENTS_PAGE_SIZE}
                    emptyMessage={
                        search || hasActiveFilters
                            ? 'Ningún cliente coincide con los filtros aplicados. Ajusta el filtro para ver resultados.'
                            : 'Todavía no hay clientes.'
                    }
                />
            )}

            <Dialog open={!!tariffsTarget} onOpenChange={(open) => !open && setTariffsTarget(null)}>
                <DialogContent className="flex h-[90vh] max-h-[90vh] w-[90vw] max-w-[90vw] flex-col gap-0 overflow-hidden overflow-y-hidden p-0 sm:max-w-[90vw]">
                    {tariffsTarget && <ClientTariffsForm client={tariffsTarget} />}
                </DialogContent>
            </Dialog>

            <Sheet
                open={!!accountStatementTarget}
                onOpenChange={(open) => !open && setAccountStatementTarget(null)}
            >
                <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
                    {accountStatementTarget && (
                        <ClientAccountStatement client={accountStatementTarget} />
                    )}
                </SheetContent>
            </Sheet>

            <AlertDialog open={!!inviteTarget} onOpenChange={(open) => !open && setInviteTarget(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>¿Dar acceso al portal a {inviteTarget?.name}?</AlertDialogTitle>
                        <AlertDialogDescription>
                            Enviaremos un correo a {inviteTarget?.email} con el enlace para crear su
                            contraseña y entrar al portal de clientes.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancelar</AlertDialogCancel>
                        <AlertDialogAction
                            disabled={invitePortal.isPending}
                            onClick={() => inviteTarget && invitePortal.mutate(inviteTarget.id)}
                        >
                            {invitePortal.isPending ? 'Enviando…' : 'Dar acceso'}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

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
