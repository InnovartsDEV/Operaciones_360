import { useMemo, useState } from 'react';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import type { Client, Member } from '@repo/shared';
import { Plus, Pencil, AlertCircle, Tag, RefreshCw, Receipt, Send, Mail, Truck, Factory, ShieldCheck } from 'lucide-react';
import { GeneratorsPanel } from '../components/generators/GeneratorsPanel';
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
import { ClientOverdueCarteraActionsForm } from '../components/forms/ClientOverdueCarteraActionsForm';
import { ClientAccountStatement } from '../components/ClientAccountStatement';
import { ClientFleetDialogContent } from '../components/client-fleet/ClientFleetDialogContent';
import { ColumnMultiFilterHeader } from '../components/column-multi-filter-header';
import { RowActions } from '../components/row-actions';
import { Button } from '../components/ui/button';
import { Badge } from '../components/ui/badge';
import { Skeleton } from '../components/ui/skeleton';
import { Alert, AlertDescription } from '../components/ui/alert';
import { ResponsiveDialog, ResponsiveDialogContent } from '@/components/responsive-dialog';
import { Sheet, SheetContent } from '../components/ui/sheet';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../components/ui/dialog';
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
    siesaVerified: { value: 'true' | 'false'; count: number }[];
    stale: boolean;
    checkedAt: string | null;
};

const CLIENTS_PAGE_SIZE = 50;
const CLIENT_FILTERS_QUERY_KEY = ['client-filters'] as const;

const CARTERA_OPTIONS: { value: ClientCarteraValue; label: string }[] = [
    { value: 'current', label: 'Al día' },
    { value: 'overdue', label: 'Vencida' },
    { value: 'unverified', label: 'Sin verificar' },
];

const SIESA_OPTIONS: { value: 'true' | 'false'; label: string }[] = [
    { value: 'true', label: 'Verificado' },
    { value: 'false', label: 'No verificado' },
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
    siesa: string[],
) {
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    if (cartera.length) params.set('cartera', cartera.join(','));
    if (status.length) params.set('status', status.join(','));
    if (siesa.length === 1) params.set('siesaVerified', siesa[0]);
    params.set('limit', String(limit));
    params.set('offset', String(offset));
    return `/api/clients?${params.toString()}`;
}

function ClientsPage() {
    const queryClient = useQueryClient();
    const { can, hasModule } = usePermissions();
    const wasteEnabled = hasModule('WASTE');
    const navigate = useNavigate();
    const isOnline = useOnlineStatus();
    const [search, setSearch] = useState('');
    const debouncedSearch = useDebouncedValue(search);
    const [carteraFilter, setCarteraFilter] = useState<string[]>([]);
    const [statusFilter, setStatusFilter] = useState<string[]>([]);
    const [siesaFilter, setSiesaFilter] = useState<string[]>([]);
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
            siesaFilter,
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
                    siesaFilter,
                ),
            ),
        placeholderData: keepPreviousData,
    });

    const clients = data?.items;
    const total = data?.total ?? 0;
    const hasActiveFilters =
        carteraFilter.length > 0 || statusFilter.length > 0 || siesaFilter.length > 0;

    const carteraOptions = useMemo(
        () =>
            CARTERA_OPTIONS.map((option) => ({
                ...option,
                count: facets?.cartera.find((item) => item.value === option.value)?.count ?? 0,
            })),
        [facets],
    );

    const siesaOptions = useMemo(
        () =>
            SIESA_OPTIONS.map((option) => ({
                ...option,
                count: facets?.siesaVerified?.find((item) => item.value === option.value)?.count ?? 0,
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
    const [fleetTarget, setFleetTarget] = useState<Client | null>(null);
    const [generatorsTarget, setGeneratorsTarget] = useState<Client | null>(null);
    const [accountStatementTarget, setAccountStatementTarget] = useState<Client | null>(null);
    const [inviteTarget, setInviteTarget] = useState<Client | null>(null);
    const [overdueCarteraTarget, setOverdueCarteraTarget] = useState<Client | null>(null);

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
        mutationFn: () => apiClient.get<Client[]>('/api/integrations/siesa/clients/sync'),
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
                id: 'siesaVerified',
                header: () => (
                    <ColumnMultiFilterHeader
                        label="SIESA"
                        options={siesaOptions}
                        selected={siesaFilter}
                        onChange={changeFilter(setSiesaFilter)}
                    />
                ),
                meta: { mobileLabel: 'SIESA' },
                enableSorting: false,
                cell: ({ row }) =>
                    row.original.siesaVerified ? (
                        <Badge variant="secondary">Verificado</Badge>
                    ) : (
                        <Badge variant="outline">No verificado</Badge>
                    ),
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
                        return (
                            <div className="flex flex-wrap items-center gap-1">
                                <Badge variant="destructive">Vencida</Badge>
                                {row.original.allowOverdueCarteraActions && (
                                    <Badge variant="outline" title={row.original.overdueCarteraActionsReason ?? undefined}>
                                        <ShieldCheck />
                                        Permitido
                                    </Badge>
                                )}
                            </div>
                        );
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
                    <RowActions
                        label="Acciones del cliente"
                        items={[
                            ...(can('siesa', 'read')
                                ? [
                                      {
                                          label: 'Estado de cuenta',
                                          icon: Receipt,
                                          onSelect: () => setAccountStatementTarget(row.original),
                                      },
                                  ]
                                : []),
                            ...(can('tariff', 'assign')
                                ? [
                                      {
                                          label: 'Tarifas',
                                          icon: Tag,
                                          onSelect: () => setTariffsTarget(row.original),
                                      },
                                  ]
                                : []),
                            {
                                label: 'Flota',
                                icon: Truck,
                                onSelect: () => setFleetTarget(row.original),
                            },
                            ...(wasteEnabled
                                ? [
                                      {
                                          label: 'Generadores',
                                          icon: Factory,
                                          onSelect: () => setGeneratorsTarget(row.original),
                                      },
                                  ]
                                : []),
                            ...(can('client', 'update')
                                ? [
                                      {
                                          label: 'Editar',
                                          icon: Pencil,
                                          onSelect: () => startEdit(row.original),
                                      },
                                  ]
                                : []),
                            ...(can('client', 'allowOverdueCartera')
                                ? [
                                      {
                                          label: row.original.allowOverdueCarteraActions
                                              ? 'Quitar permiso con cartera'
                                              : 'Permitir acciones con cartera',
                                          icon: ShieldCheck,
                                          onSelect: () => setOverdueCarteraTarget(row.original),
                                      },
                                  ]
                                : []),
                            ...(can('client', 'invitePortal') && row.original.email
                                ? [
                                      {
                                          label: 'Dar acceso al portal',
                                          icon: Send,
                                          onSelect: () => setInviteTarget(row.original),
                                      },
                                  ]
                                : []),
                            ...(can('notification', 'read')
                                ? [
                                      {
                                          label: 'Historial de correos',
                                          icon: Mail,
                                          onSelect: () => {
                                              navigate({
                                                  to: '/notifications',
                                                  search: { clientId: row.original.id },
                                              });
                                          },
                                      },
                                  ]
                                : []),
                        ]}
                    />
                ),
            },
        ];
    }, [can, wasteEnabled, memberNameById, toggleActive, carteraOptions, statusOptions, siesaOptions, carteraFilter, statusFilter, siesaFilter, navigate]);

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
                    placeholder="Buscar por nombre, código o documento"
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
                    label="SIESA"
                    options={siesaOptions}
                    selected={siesaFilter}
                    onChange={changeFilter(setSiesaFilter)}
                />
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
                <DialogContent className="flex max-h-[90vh] w-[90vw] max-w-[90vw] flex-col gap-0 overflow-hidden overflow-y-hidden p-0 sm:max-w-[90vw]">
                    {tariffsTarget && <ClientTariffsForm client={tariffsTarget} />}
                </DialogContent>
            </Dialog>

            <Dialog open={!!generatorsTarget} onOpenChange={(open) => !open && setGeneratorsTarget(null)}>
                <DialogContent className="flex max-h-[90vh] w-[90vw] max-w-[90vw] flex-col gap-0 overflow-hidden p-0 sm:max-w-4xl">
                    {generatorsTarget && (
                        <>
                            <DialogHeader className="border-b border-border px-6 py-4">
                                <DialogTitle>Generadores de {generatorsTarget.name}</DialogTitle>
                                <DialogDescription>
                                    Empresas o personas que generan los residuos de este cliente. Un generador puede
                                    estar en varios clientes.
                                </DialogDescription>
                            </DialogHeader>
                            <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
                                <GeneratorsPanel
                                    basePath={`/api/clients/${generatorsTarget.id}/generators`}
                                    canAdd={can('client', 'update')}
                                    canEdit={can('client', 'update')}
                                    canRemove={can('client', 'update')}
                                />
                            </div>
                        </>
                    )}
                </DialogContent>
            </Dialog>

            <Dialog open={!!fleetTarget} onOpenChange={(open) => !open && setFleetTarget(null)}>
                <DialogContent className="flex max-h-[90vh] w-[90vw] max-w-[90vw] flex-col gap-0 overflow-hidden p-0 sm:max-w-5xl">
                    {fleetTarget && <ClientFleetDialogContent client={fleetTarget} canEdit={can('client', 'update')} />}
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

            <Dialog open={!!overdueCarteraTarget} onOpenChange={(open) => !open && setOverdueCarteraTarget(null)}>
                <DialogContent className="sm:max-w-lg">
                    {overdueCarteraTarget && (
                        <ClientOverdueCarteraActionsForm
                            client={overdueCarteraTarget}
                            onDone={() => setOverdueCarteraTarget(null)}
                        />
                    )}
                </DialogContent>
            </Dialog>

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
