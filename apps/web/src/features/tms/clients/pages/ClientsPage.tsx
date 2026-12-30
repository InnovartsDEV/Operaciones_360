import { statusBadgeClass } from '@/lib/tone-colors';
import { useMemo, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import type { Client } from '@repo/shared';
import { Plus, Pencil, AlertCircle, Tag, Send, Mail, Truck, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../../../../lib/api-client';
import { usePermissions } from '../../../../lib/permissions';
import { useDebouncedValue } from '../../../../hooks/use-debounced-value';
import { AppLayout } from '../../../../components/AppLayout';
import { DataTable } from '../../../../components/data-table';
import { TruncatedText } from '../../../../components/truncated-text';
import { ClientForm, clientsQueryKey } from '../components/ClientForm';
import { ClientTariffsForm } from '../components/ClientTariffsForm';
import { ClientOverdueCarteraActionsForm } from '../components/ClientOverdueCarteraActionsForm';
import { ClientFleetDialogContent } from '../../../../components/client-fleet/ClientFleetDialogContent';
import { ColumnMultiFilterHeader } from '../../../../components/column-multi-filter-header';
import { RowActions } from '../../../../components/row-actions';
import { sortRowActions, useRowActionExtensions } from '../../../../lib/extensions';
import { ExtensionToolbar } from '../../../../components/ExtensionToolbar';
import { CLIENT_FILTERS_QUERY_KEY } from '../lib/client-filters';
import { Button } from '../../../../components/ui/button';
import { Badge } from '../../../../components/ui/badge';
import { Skeleton } from '../../../../components/ui/skeleton';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { ResponsiveDialog, ResponsiveDialogContent } from '@/components/responsive-dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '../../../../components/ui/alert-dialog';
import { Command, CommandInput } from '../../../../components/ui/command';
import { OfflineOrSkeleton } from '../../../../components/pwa/OfflineOrSkeleton';
import { useOnlineStatus } from '../../../../hooks/use-online-status';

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
const NO_FILTERS: string[] = [];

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

export function ClientsPage() {
    const queryClient = useQueryClient();
    const { can, hasModule, siesaEnabled } = usePermissions();
    const showSiesa = siesaEnabled;
    const showCartera = siesaEnabled && hasModule('CREDIT_CHECK');
    const clientExtensions = useRowActionExtensions('clients.row-actions');
    const navigate = useNavigate();
    const isOnline = useOnlineStatus();
    const [search, setSearch] = useState('');
    const debouncedSearch = useDebouncedValue(search);
    const [carteraFilter, setCarteraFilter] = useState<string[]>([]);
    const [statusFilter, setStatusFilter] = useState<string[]>([]);
    const [siesaFilter, setSiesaFilter] = useState<string[]>([]);
    const [pagination, setPagination] = useState({ pageIndex: 0, pageSize: CLIENTS_PAGE_SIZE });
    const activeCarteraFilter = showCartera ? carteraFilter : NO_FILTERS;
    const activeSiesaFilter = showSiesa ? siesaFilter : NO_FILTERS;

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
            activeCarteraFilter,
            statusFilter,
            activeSiesaFilter,
            pagination.pageIndex,
            pagination.pageSize,
        ],
        queryFn: () =>
            apiClient.get<ClientsResponse>(
                buildClientsPath(
                    debouncedSearch,
                    pagination.pageSize,
                    pagination.pageIndex * pagination.pageSize,
                    activeCarteraFilter,
                    statusFilter,
                    activeSiesaFilter,
                ),
            ),
        placeholderData: keepPreviousData,
    });

    const clients = data?.items;
    const total = data?.total ?? 0;
    const hasActiveFilters =
        activeCarteraFilter.length > 0 || statusFilter.length > 0 || activeSiesaFilter.length > 0;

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

    const [editingClient, setEditingClient] = useState<Client | null>(null);
    const [showForm, setShowForm] = useState(false);
    const [deleteTarget, setDeleteTarget] = useState<Client | null>(null);
    const [tariffsTarget, setTariffsTarget] = useState<Client | null>(null);
    const [fleetTarget, setFleetTarget] = useState<Client | null>(null);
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
            ...(showSiesa
                ? [
                      {
                          id: 'siesaVerified',
                          header: () => (
                              <ColumnMultiFilterHeader
                                  label="SIESA"
                                  options={siesaOptions}
                                  selected={activeSiesaFilter}
                                  onChange={changeFilter(setSiesaFilter)}
                              />
                          ),
                          meta: { mobileLabel: 'SIESA' },
                          enableSorting: false,
                          cell: ({ row }: { row: { original: ClientListItem } }) =>
                              row.original.siesaVerified ? (
                                  <Badge variant="secondary">Verificado</Badge>
                              ) : (
                                  <Badge variant="outline">No verificado</Badge>
                              ),
                      } satisfies ColumnDef<ClientListItem>,
                  ]
                : []),
            ...(showCartera
                ? [
                      {
                          id: 'cartera',
                          header: () => (
                              <ColumnMultiFilterHeader
                                  label="Cartera"
                                  options={carteraOptions}
                                  selected={activeCarteraFilter}
                                  onChange={changeFilter(setCarteraFilter)}
                              />
                          ),
                          meta: { mobileLabel: 'Cartera' },
                          enableSorting: false,
                          cell: ({ row }: { row: { original: ClientListItem } }) => {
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
                      } satisfies ColumnDef<ClientListItem>,
                  ]
                : []),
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
                        <Badge variant="outline" className={statusBadgeClass(row.original.isActive)} asChild>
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
                        <Badge variant="outline" className={statusBadgeClass(row.original.isActive)}>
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
                        items={sortRowActions([
                            ...(can('tariff', 'assign')
                                ? [
                                      {
                                          order: 20,
                                          label: 'Tarifas',
                                          icon: Tag,
                                          onSelect: () => setTariffsTarget(row.original),
                                      },
                                  ]
                                : []),
                            {
                                order: 30,
                                label: 'Flota',
                                icon: Truck,
                                onSelect: () => setFleetTarget(row.original),
                            },
                            ...clientExtensions.actionsFor(row.original),
                            ...(can('client', 'update')
                                ? [
                                      {
                                          order: 50,
                                          label: 'Editar',
                                          icon: Pencil,
                                          onSelect: () => startEdit(row.original),
                                      },
                                  ]
                                : []),
                            ...(can('client', 'allowOverdueCartera')
                                ? [
                                      {
                                          order: 60,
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
                                          order: 70,
                                          label: 'Dar acceso al portal',
                                          icon: Send,
                                          onSelect: () => setInviteTarget(row.original),
                                      },
                                  ]
                                : []),
                            ...(can('notification', 'read')
                                ? [
                                      {
                                          order: 80,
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
                        ])}
                    />
                ),
            },
        ];
    }, [can, clientExtensions, toggleActive, carteraOptions, statusOptions, siesaOptions, activeCarteraFilter, statusFilter, activeSiesaFilter, showCartera, showSiesa, navigate]);

    return (
        <AppLayout breadcrumbs={[{ label: 'Inicio', to: '/organizations' }, { label: 'Clientes' }]}>
            <div className="flex flex-wrap items-center justify-between gap-4">
                <h1 className="text-2xl font-semibold text-foreground">Clientes</h1>
                <div className="flex flex-wrap items-center gap-2">
                    <ExtensionToolbar point="clients.toolbar" />
                    {can('client', 'create') && (
                        <Button disabled={!isOnline} onClick={startCreate}>
                            <Plus />
                            Crear cliente
                        </Button>
                    )}
                </div>
            </div>

            <div className="grid w-full max-w-sm gap-2">
                <Command
                    shouldFilter={false}
                    className="h-auto w-full gap-1 rounded-lg! bg-transparent p-0"
                >
                    <CommandInput
                        id="filter-search-clients"
                        value={search}
                        onValueChange={changeSearch}
                        placeholder="Buscar por nombre, código o documento"
                        aria-label="Buscar clientes"
                    />
                </Command>
                {showCartera && facets?.stale && (
                    <p className="text-xs text-muted-foreground">
                        La cartera se está actualizando; algunos clientes pueden figurar como «Sin
                        verificar».
                    </p>
                )}
            </div>

            <div className="flex flex-wrap items-center gap-4 md:hidden">
                {showSiesa && (
                    <ColumnMultiFilterHeader
                        label="SIESA"
                        options={siesaOptions}
                        selected={activeSiesaFilter}
                        onChange={changeFilter(setSiesaFilter)}
                    />
                )}
                {showCartera && (
                    <ColumnMultiFilterHeader
                        label="Cartera"
                        options={carteraOptions}
                        selected={activeCarteraFilter}
                        onChange={changeFilter(setCarteraFilter)}
                    />
                )}
                <ColumnMultiFilterHeader
                    label="Estado"
                    options={statusOptions}
                    selected={statusFilter}
                    onChange={changeFilter(setStatusFilter)}
                />
            </div>

            <ResponsiveDialog open={showForm} onOpenChange={setShowForm}>
                <ResponsiveDialogContent
                    size="form"
                    className="flex max-h-[90vh] flex-col gap-0 overflow-hidden p-0"
                >
                    <ClientForm
                        client={editingClient ?? undefined}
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
                    emptyTitle={
                        search || hasActiveFilters ? 'Sin coincidencias' : 'Todavía no hay clientes'
                    }
                    emptyMessage={
                        search || hasActiveFilters
                            ? 'Ningún cliente coincide con los filtros aplicados. Ajusta el filtro para ver resultados.'
                            : 'Crea tu primer cliente para empezar a gestionar solicitudes.'
                    }
                    emptyAction={
                        !search &&
                        !hasActiveFilters &&
                        can('client', 'create') ? (
                            <Button disabled={!isOnline} onClick={startCreate}>
                                <Plus />
                                Crear cliente
                            </Button>
                        ) : undefined
                    }
                />
            )}

            <ResponsiveDialog open={!!tariffsTarget} onOpenChange={(open) => !open && setTariffsTarget(null)}>
                <ResponsiveDialogContent size="detail" fixedChrome>
                    {tariffsTarget && <ClientTariffsForm client={tariffsTarget} />}
                </ResponsiveDialogContent>
            </ResponsiveDialog>

            {clientExtensions.dialogs}

            <ResponsiveDialog open={!!fleetTarget} onOpenChange={(open) => !open && setFleetTarget(null)}>
                <ResponsiveDialogContent size="detail" fixedChrome>
                    {fleetTarget && <ClientFleetDialogContent client={fleetTarget} canEdit={can('client', 'update')} />}
                </ResponsiveDialogContent>
            </ResponsiveDialog>

            <ResponsiveDialog open={!!overdueCarteraTarget} onOpenChange={(open) => !open && setOverdueCarteraTarget(null)}>
                <ResponsiveDialogContent size="form">
                    {overdueCarteraTarget && (
                        <ClientOverdueCarteraActionsForm
                            client={overdueCarteraTarget}
                            onDone={() => setOverdueCarteraTarget(null)}
                        />
                    )}
                </ResponsiveDialogContent>
            </ResponsiveDialog>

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
