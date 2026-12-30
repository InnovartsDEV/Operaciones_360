import { formatDate } from '@/lib/date-time';
import { Suspense, lazy, useEffect, useState } from 'react';
import { Link, getRouteApi } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'motion/react';
import { ORDER_STAGE_CATEGORY_ORDER, orderDisplayStages, orderStageDisplay, type Member, type OrderWorkflowStateRef, type TreatmentWithWasteTypes, type WasteRequest } from '@repo/shared';
import { Plus, AlertCircle, Download, Truck, Settings, Columns3, List, SquareKanban, Map } from 'lucide-react';
import { apiClient, ApiError } from '../../../../lib/api-client';
import { useHasModule, usePermissions } from '../../../../lib/permissions';
import { useBusinessTerms } from '../../../../lib/business-terms';
import { useOnlineStatus } from '../../../../hooks/use-online-status';
import { WASTE_REQUEST_CATALOG_CODES, useParametersForType } from '../../../../lib/waste-request-catalogs';
import { AppLayout } from '../../../../components/AppLayout';
import { EmptyState } from '../../../../components/empty-state';
import { SearchInput } from '../../../../components/search-input';
import { OfflineOrSkeleton } from '../../../../components/pwa/OfflineOrSkeleton';
import { wasteRequestsQueryKey } from '../../../../lib/order-query-keys';
import { WasteRequestStatusForm } from '../components/WasteRequestStatusForm';
import { WasteRequestScheduleForm } from '../components/WasteRequestScheduleForm';
import { WasteRequestAssigneeForm } from '../components/WasteRequestAssigneeForm';
import { WasteRequestBulkAssigneeForm } from '../components/WasteRequestBulkAssigneeForm';
import { Button } from '../../../../components/ui/button';
import { Badge } from '../../../../components/ui/badge';
import { Label } from '../../../../components/ui/label';
import { Skeleton } from '../../../../components/ui/skeleton';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { Card } from '../../../../components/ui/card';
import { fadeUp, staggerContainer } from '../../../../lib/motion';
import { ResponsiveDialog, ResponsiveDialogContent } from '@/components/responsive-dialog';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '../../../../components/ui/tabs';
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '../../../../components/ui/dropdown-menu';
import { OrderStageBadge } from '../components/waste-request-status-badge';
import { useOrderWorkflowStages } from '../api/workflow';
import { stageOffers } from '../lib/order-stage';
import { WasteRequestDetail } from '../components/WasteRequestDetail';
import { WasteRequestsListFilters } from '../components/WasteRequestsListFilters';
import { type ClientStatusFilterValue, FILTER_ALL, HIDDEN_COLUMNS_STORAGE_KEY, type RequiresTransportFilterValue, STATUS_FILTER_ALL, type StatusFilterValue, statusFilterOptions, type WasteRequestsResponse, buildBoardPath, buildExportPath, buildListPath, currencyFormatter, loadHiddenColumns } from '../lib/orders-list';
import { WasteRequestFlags, WasteRequestsTable } from '../components/WasteRequestsTable';

const routeApi = getRouteApi('/orders');

const PickupRequestsMap = lazy(() =>
    import('../components/PickupRequestsMap').then((m) => ({ default: m.PickupRequestsMap })),
);

export function WasteRequestsPage() {
    const { can } = usePermissions();
    const quotesEnabled = useHasModule('QUOTES');
    const terms = useBusinessTerms();
    const isOnline = useOnlineStatus();
    const workflowStages = useOrderWorkflowStages();
    const [tab, setTab] = useState<'tablero' | 'listado' | 'mapa'>('listado');
    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState<StatusFilterValue>(STATUS_FILTER_ALL);
    const [treatmentFilter, setTreatmentFilter] = useState<string>(FILTER_ALL);
    const [wasteTypeFilter, setWasteTypeFilter] = useState<string>(FILTER_ALL);
    const [clientStatusFilter, setClientStatusFilter] = useState<ClientStatusFilterValue>(FILTER_ALL);
    const [assignedMemberFilter, setAssignedMemberFilter] = useState<string>(FILTER_ALL);
    const [requiresTransportFilter, setRequiresTransportFilter] =
        useState<RequiresTransportFilterValue>(FILTER_ALL);
    const [overdueOnly, setOverdueOnly] = useState(false);
    const [readyToCloseOnly, setReadyToCloseOnly] = useState(false);
    const [hiddenStatuses, setHiddenStatuses] = useState<Set<string>>(loadHiddenColumns);
    const [detailTarget, setDetailTarget] = useState<WasteRequest | null>(null);
    const routeSearch = routeApi.useSearch();
    const navigateRoute = routeApi.useNavigate();
    const [deepLink, setDeepLink] = useState<{ id: string; quote: boolean } | null>(() =>
        routeSearch.solicitud ? { id: routeSearch.solicitud, quote: !!routeSearch.cotizar } : null,
    );

    useEffect(() => {
        if (routeSearch.solicitud) void navigateRoute({ search: {}, replace: true });
    }, [routeSearch.solicitud, navigateRoute]);
    const [assignTarget, setAssignTarget] = useState<WasteRequest | null>(null);
    const [statusTarget, setStatusTarget] = useState<WasteRequest | null>(null);
    const [scheduleTarget, setScheduleTarget] = useState<WasteRequest | null>(null);
    const [bulkAssignTarget, setBulkAssignTarget] = useState<string[] | null>(null);

    useEffect(() => {
        localStorage.setItem(HIDDEN_COLUMNS_STORAGE_KEY, JSON.stringify([...hiddenStatuses]));
    }, [hiddenStatuses]);

    function toggleStatus(status: string) {
        setHiddenStatuses((prev) => {
            const next = new Set(prev);
            if (next.has(status)) next.delete(status);
            else next.add(status);
            return next;
        });
    }

    const measurementUnits = useParametersForType(WASTE_REQUEST_CATALOG_CODES.measurementUnit);
    const measurementUnitName = (id: string) =>
        measurementUnits.data?.find((p) => p.id === id)?.name ?? id;
    const quantitiesText = (wr: WasteRequest) =>
        wr.items
            .map((item) => `${item.approximateQuantity} ${measurementUnitName(item.measurementUnitId)}`)
            .join(', ') || '—';

    const documentValue = (wr: WasteRequest) => wr.requesterRut || wr.requesterDocumentNumber;

    const boardQuery = useQuery({
        queryKey: [...wasteRequestsQueryKey, 'board', search],
        queryFn: () => apiClient.get<WasteRequestsResponse>(buildBoardPath(search)),
        enabled: tab === 'tablero',
    });

    const listQuery = useQuery({
        queryKey: [
            ...wasteRequestsQueryKey,
            'list',
            search,
            statusFilter,
            treatmentFilter,
            wasteTypeFilter,
            clientStatusFilter,
            assignedMemberFilter,
            requiresTransportFilter,
            overdueOnly,
            readyToCloseOnly,
        ],
        queryFn: () =>
            apiClient.get<WasteRequestsResponse>(
                buildListPath(
                    search,
                    statusFilter,
                    treatmentFilter,
                    wasteTypeFilter,
                    clientStatusFilter,
                    assignedMemberFilter,
                    requiresTransportFilter,
                    overdueOnly,
                    readyToCloseOnly,
                ),
            ),
        enabled: tab === 'listado',
    });

    const membersQuery = useQuery({
        queryKey: ['members', { role: 'comercial' }],
        queryFn: () => apiClient.get<Member[]>('/api/members?role=comercial'),
    });

    const treatmentsQuery = useQuery({
        queryKey: ['treatments', 'active'],
        queryFn: () => apiClient.get<TreatmentWithWasteTypes[]>('/api/treatments'),
        enabled: tab === 'listado' && terms.wasteEnabled,
    });

    const mapQuery = useQuery({
        queryKey: [...wasteRequestsQueryKey, 'map', search],
        queryFn: () => apiClient.get<WasteRequestsResponse>(buildBoardPath(search)),
        enabled: tab === 'mapa',
    });

    const boardRequests = boardQuery.data?.items;
    const listRequests = listQuery.data?.items;
    const listTotal = listQuery.data?.total ?? 0;
    const wasteTypesName = (wr: WasteRequest) =>
        wr.items.map((item) => item.wasteType?.name ?? item.wasteTypeId).join(', ') || `Sin ${terms.items}`;
    const pickupFrequencies = useParametersForType(WASTE_REQUEST_CATALOG_CODES.pickupFrequency);
    const pickupFrequencyName = (id: string | null) =>
        id ? (pickupFrequencies.data?.find((p) => p.id === id)?.name ?? id) : 'Sin definir';
    const mapPins = (mapQuery.data?.items ?? []).filter(
        (wr) => wr.requiresTransport && wr.pickupLat !== null && wr.pickupLng !== null,
    );

    const defaultStages = (workflowStages.data?.states ?? []).filter(
        (stage) => quotesEnabled || (stage.category !== 'QUOTING' && stage.category !== 'QUOTED'),
    );
    const seenStageCodes = new Set(defaultStages.map((stage) => stage.code));
    const legacyStages: OrderWorkflowStateRef[] = [];
    for (const wr of [...(boardRequests ?? []), ...(listRequests ?? [])]) {
        const stage = wr.workflowState;
        if (seenStageCodes.has(stage.code)) continue;
        seenStageCodes.add(stage.code);
        legacyStages.push(stage);
    }
    const mergedStages = [...defaultStages, ...legacyStages].sort(
        (a, b) => ORDER_STAGE_CATEGORY_ORDER.indexOf(a.category) - ORDER_STAGE_CATEGORY_ORDER.indexOf(b.category),
    );
    const columns = orderDisplayStages(mergedStages);
    const columnLabel = (key: string) => columns.find((column) => column.key === key)?.label ?? key;
    const stageKey = (wr: WasteRequest) => orderStageDisplay(wr).key;
    const hiddenWithRequests = columns
        .map((column) => column.key)
        .filter((key) => hiddenStatuses.has(key) && boardRequests?.some((wr) => stageKey(wr) === key));
    const hiddenCount = columns.filter((column) => hiddenStatuses.has(column.key)).length;
    const visibleColumns = columns.filter((column) => !hiddenStatuses.has(column.key));
    const carteraPendingRequests =
        boardRequests?.filter(
            (wr) => stageOffers(workflowStages.data, wr, 'CREDIT_APPROVE') && wr.carteraHasOverdue === true,
        ) ?? [];
    const carteraPendingCount = carteraPendingRequests.length;

    return (
        <AppLayout breadcrumbs={[{ label: 'Inicio', to: '/organizations' }, { label: terms.requests }]}>
            <div className="flex flex-wrap items-center justify-between gap-4">
                <h1 className="text-2xl font-semibold text-foreground">{terms.requests}</h1>
                <div className="flex flex-wrap items-center gap-2">
                    {tab === 'tablero' && (
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button variant="outline" size="sm">
                                    <Columns3 />
                                    Columnas
                                    {hiddenCount > 0 && (
                                        <Badge variant="secondary" className="ml-1">
                                            {hiddenCount} ocultas
                                        </Badge>
                                    )}
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-64">
                                <DropdownMenuLabel>Estados visibles</DropdownMenuLabel>
                                <DropdownMenuSeparator />
                                {columns.map((column) => (
                                    <DropdownMenuCheckboxItem
                                        key={column.key}
                                        checked={!hiddenStatuses.has(column.key)}
                                        onSelect={(e) => e.preventDefault()}
                                        onCheckedChange={() => toggleStatus(column.key)}
                                    >
                                        {column.label}
                                    </DropdownMenuCheckboxItem>
                                ))}
                            </DropdownMenuContent>
                        </DropdownMenu>
                    )}
                    {can('wasteRequest', 'export') &&
                        (isOnline ? (
                            <Button variant="outline" size="sm" asChild>
                                <a
                                    href={buildExportPath({
                                        search,
                                        statusFilter,
                                        treatmentFilter,
                                        wasteTypeFilter,
                                        clientStatusFilter,
                                        assignedMemberFilter,
                                        requiresTransportFilter,
                                        overdueOnly,
                                        readyToCloseOnly,
                                    })}
                                    target="_blank"
                                    rel="noreferrer"
                                >
                                    <Download />
                                    Exportar CSV
                                </a>
                            </Button>
                        ) : (
                            <Button variant="outline" size="sm" disabled>
                                <Download />
                                Exportar CSV
                            </Button>
                        ))}
                    {(can('wasteRequest', 'manageNotificationSettings') || can('parameter', 'update')) &&
                        (isOnline ? (
                            <Button variant="outline" size="icon" asChild>
                                <Link to="/orders/settings" aria-label="Configuración de solicitudes">
                                    <Settings />
                                </Link>
                            </Button>
                        ) : (
                            <Button variant="outline" size="icon" disabled aria-label="Configuración de solicitudes">
                                <Settings />
                            </Button>
                        ))}
                    {can('wasteRequest', 'create') &&
                        (isOnline ? (
                            <Button asChild>
                                <Link to="/orders/new">
                                    <Plus />
                                    {terms.newRequest}
                                </Link>
                            </Button>
                        ) : (
                            <Button disabled>
                                <Plus />
                                {terms.newRequest}
                            </Button>
                        ))}
                </div>
            </div>

            <Tabs value={tab} onValueChange={(v) => setTab(v as 'listado' | 'tablero' | 'mapa')}>
                <TabsList variant={"line"}>
                    <TabsTrigger value="listado">
                        <List className="size-3.5" aria-hidden="true" />
                        Listado
                    </TabsTrigger>
                    <TabsTrigger value="tablero">
                        <SquareKanban className="size-3.5" aria-hidden="true" />
                        Tablero
                    </TabsTrigger>
                    <TabsTrigger value="mapa">
                        <Map className="size-3.5" aria-hidden="true" />
                        Mapa
                    </TabsTrigger>
                </TabsList>
                

                <TabsContent value="listado" className="flex flex-col gap-4 py-2">
                    <WasteRequestsListFilters
                        search={search}
                        onSearchChange={setSearch}
                        statusFilter={statusFilter}
                        statusOptions={statusFilterOptions(columns)}
                        onStatusFilterChange={setStatusFilter}
                        treatmentFilter={treatmentFilter}
                        onTreatmentFilterChange={setTreatmentFilter}
                        treatments={treatmentsQuery.data}
                        wasteTypeFilter={wasteTypeFilter}
                        onWasteTypeFilterChange={setWasteTypeFilter}
                        clientStatusFilter={clientStatusFilter}
                        onClientStatusFilterChange={setClientStatusFilter}
                        assignedMemberFilter={assignedMemberFilter}
                        onAssignedMemberFilterChange={setAssignedMemberFilter}
                        members={membersQuery.data}
                        requiresTransportFilter={requiresTransportFilter}
                        onRequiresTransportFilterChange={setRequiresTransportFilter}
                        overdueOnly={overdueOnly}
                        onOverdueOnlyChange={setOverdueOnly}
                        readyToCloseOnly={readyToCloseOnly}
                        onReadyToCloseOnlyChange={setReadyToCloseOnly}
                    />

                    {listQuery.error && (
                        <Alert variant="destructive">
                            <AlertCircle />
                            <AlertDescription>
                                {(listQuery.error as ApiError).message ?? 'No se pudieron cargar las solicitudes.'}
                            </AlertDescription>
                        </Alert>
                    )}

                    {listQuery.isPending && (
                        <OfflineOrSkeleton>
                            <div className="flex flex-col gap-2">
                                <Skeleton className="h-10 w-full" />
                                <Skeleton className="h-10 w-full" />
                                <Skeleton className="h-10 w-full" />
                            </div>
                        </OfflineOrSkeleton>
                    )}

                    {!listQuery.isPending && (!listRequests || listRequests.length === 0) && (
                        <EmptyState
                            title={
                                search || statusFilter !== STATUS_FILTER_ALL
                                    ? 'Sin coincidencias'
                                    : `Todavía no hay ${terms.requests.toLowerCase()}`
                            }
                            description={
                                search || statusFilter !== STATUS_FILTER_ALL
                                    ? 'Ninguna coincide con los filtros aplicados.'
                                    : 'Crea la primera para empezar.'
                            }
                            action={
                                !search &&
                                statusFilter === STATUS_FILTER_ALL &&
                                can('wasteRequest', 'create') ? (
                                    isOnline ? (
                                        <Button asChild>
                                            <Link to="/orders/new">
                                                <Plus />
                                                {terms.newRequest}
                                            </Link>
                                        </Button>
                                    ) : (
                                        <Button disabled>
                                            <Plus />
                                            {terms.newRequest}
                                        </Button>
                                    )
                                ) : undefined
                            }
                        />
                    )}

                    {!!listRequests?.length && (
                        <WasteRequestsTable
                            requests={listRequests}
                            wasteTypesName={wasteTypesName}
                            quantitiesText={quantitiesText}
                            documentValue={documentValue}
                            pickupFrequencyName={pickupFrequencyName}
                            onOpenDetail={(wr) => setDetailTarget(wr)}
                            onAssign={(wr) => setAssignTarget(wr)}
                            onChangeStatus={(wr) => setStatusTarget(wr)}
                            onSchedule={(wr) => setScheduleTarget(wr)}
                            onBulkAssign={(ids) => setBulkAssignTarget(ids)}
                            filterKey={[
                                search,
                                statusFilter,
                                treatmentFilter,
                                wasteTypeFilter,
                                clientStatusFilter,
                                assignedMemberFilter,
                                requiresTransportFilter,
                                overdueOnly,
                                readyToCloseOnly,
                            ].join('|')}
                            emptyMessage={`No hay solicitudes para mostrar (${listTotal} en total).`}
                        />
                    )}
                </TabsContent>
                
                <TabsContent value="tablero" className="flex flex-col gap-4 py-2">
                    <div className="grid max-w-xs gap-2">
                        <Label htmlFor="filter-search-board">Buscar por folio o solicitante</Label>
                        <SearchInput
                            id="filter-search-board"
                            value={search}
                            onValueChange={setSearch}
                            placeholder="Ej. RCH-00001"
                            aria-label="Buscar por folio o solicitante"
                        />
                    </div>

                    {boardQuery.error && (
                        <Alert variant="destructive">
                            <AlertCircle />
                            <AlertDescription>
                                {(boardQuery.error as ApiError).message ?? 'No se pudieron cargar las solicitudes.'}
                            </AlertDescription>
                        </Alert>
                    )}

                    {boardQuery.isPending && (
                        <OfflineOrSkeleton>
                            <div className="flex gap-4">
                                <Skeleton className="h-96 w-72 shrink-0" />
                                <Skeleton className="h-96 w-72 shrink-0" />
                                <Skeleton className="h-96 w-72 shrink-0" />
                                <Skeleton className="h-96 w-72 shrink-0" />
                            </div>
                        </OfflineOrSkeleton>
                    )}

                    {!boardQuery.isPending && (!boardRequests || boardRequests.length === 0) && (
                        <EmptyState
                            title={search ? 'Sin coincidencias' : `Todavía no hay ${terms.requests.toLowerCase()}`}
                            description={
                                search ? 'Ninguna coincide con la búsqueda.' : undefined
                            }
                        />
                    )}

                    {carteraPendingCount > 0 && (
                        <Alert variant="warning">
                            <AlertCircle />
                            <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
                                <span>
                                    {carteraPendingCount === 1
                                        ? '1 solicitud con cartera pendiente espera aprobación comercial.'
                                        : `${carteraPendingCount} solicitudes con cartera pendiente esperan aprobación comercial.`}
                                </span>
                                <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => {
                                        setHiddenStatuses((prev) => {
                                            const next = new Set(prev);
                                            carteraPendingRequests.forEach((wr) => next.delete(stageKey(wr)));
                                            return next;
                                        });
                                        if (carteraPendingRequests[0]) {
                                            setDetailTarget(carteraPendingRequests[0]);
                                        }
                                    }}
                                >
                                    Ver
                                </Button>
                            </AlertDescription>
                        </Alert>
                    )}

                    {hiddenWithRequests.length > 0 && (
                        <Alert>
                            <AlertCircle />
                            <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
                                <span>
                                    {hiddenWithRequests.length === 1
                                        ? `Hay solicitudes en "${columnLabel(hiddenWithRequests[0])}", que está oculta.`
                                        : `Hay solicitudes en ${hiddenWithRequests.length} estados ocultos.`}
                                </span>
                                <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() =>
                                        setHiddenStatuses((prev) => {
                                            const next = new Set(prev);
                                            hiddenWithRequests.forEach((s) => next.delete(s));
                                            return next;
                                        })
                                    }
                                >
                                    Mostrar
                                </Button>
                            </AlertDescription>
                        </Alert>
                    )}

                    {!!boardRequests?.length && (
                        <div className="flex flex-1 gap-4 overflow-x-auto pb-2">
                            {visibleColumns.map((column) => {
                                const columnRequests = boardRequests.filter((wr) => stageKey(wr) === column.key);
                                return (
                                    <div key={column.key} className="flex w-72 shrink-0 flex-col gap-3">
                                        <div className="flex items-center justify-between px-1">
                                            <div className="flex items-center gap-2">
                                                <OrderStageBadge display={column} />
                                            </div>
                                            <span className="text-xs text-muted-foreground">{columnRequests.length}</span>
                                        </div>
                                        <motion.div
                                            variants={staggerContainer}
                                            initial="hidden"
                                            animate="visible"
                                            className="flex flex-col gap-2 overflow-y-auto rounded-lg bg-muted/30 p-2"
                                            style={{ minHeight: '4rem' }}
                                        >
                                            {columnRequests.length === 0 && (
                                                <p className="px-2 py-6 text-center text-xs text-muted-foreground">
                                                    Sin solicitudes
                                                </p>
                                            )}
                                            {columnRequests.map((wr) => (
                                                <motion.div key={wr.id} variants={fadeUp}>
                                                    <Card
                                                        size="sm"
                                                        role="button"
                                                        tabIndex={0}
                                                        onClick={() => setDetailTarget(wr)}
                                                        onKeyDown={(e) => e.key === 'Enter' && setDetailTarget(wr)}
                                                        className="cursor-pointer gap-2 px-3 transition-colors hover:bg-muted"
                                                    >
                                                        <div className="flex items-center justify-between gap-2">
                                                            <span className="font-mono text-xs text-muted-foreground">{wr.folio}</span>
                                                            {wr.requiresTransport && (
                                                                <Truck className="size-3.5 text-muted-foreground" />
                                                            )}
                                                        </div>
                                                        <p className="text-sm font-medium text-foreground">{wr.requesterName}</p>
                                                        <p className="text-xs text-muted-foreground">{wasteTypesName(wr)}</p>
                                                        {wr.tariffValue !== null && (
                                                            <p className="text-xs font-medium text-foreground">
                                                                {currencyFormatter.format(wr.tariffValue)}
                                                            </p>
                                                        )}
                                                        <p className="text-xs text-muted-foreground">
                                                            {formatDate(wr.submittedAt)}
                                                        </p>
                                                        <p className="text-xs text-muted-foreground">
                                                            {wr.assignedMember
                                                                ? `Responsable: ${wr.assignedMember.user.name}`
                                                                : 'Sin asignar'}
                                                        </p>
                                                        <WasteRequestFlags wasteRequest={wr} />
                                                    </Card>
                                                </motion.div>
                                            ))}
                                        </motion.div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </TabsContent>

                

                <TabsContent value="mapa" className="flex flex-col gap-4 py-2">
                    <div className="grid gap-2 sm:max-w-sm">
                        <Label htmlFor="filter-search-map">Buscar por folio o solicitante</Label>
                        <SearchInput
                            id="filter-search-map"
                            value={search}
                            onValueChange={setSearch}
                            placeholder="Ej. RCH-00001"
                            aria-label="Buscar por folio o solicitante"
                        />
                    </div>

                    {mapQuery.error && (
                        <Alert variant="destructive">
                            <AlertCircle />
                            <AlertDescription>
                                {(mapQuery.error as ApiError).message ?? 'No se pudieron cargar las solicitudes.'}
                            </AlertDescription>
                        </Alert>
                    )}

                    {mapQuery.isPending && (
                        <Skeleton className="h-[60svh] w-full lg:h-[calc(100dvh_-_270px)] lg:min-h-96" />
                    )}

                    {!mapQuery.isPending && mapPins.length === 0 && (
                        <EmptyState
                            title="Sin ubicaciones"
                            description="Ninguna solicitud con transporte tiene una ubicación marcada todavía."
                        />
                    )}

                    {mapPins.length > 0 && (
                        <Suspense
                            fallback={
                                <Skeleton className="h-[60svh] w-full lg:h-[calc(100dvh_-_270px)] lg:min-h-96" />
                            }
                        >
                            <PickupRequestsMap requests={mapPins} frequencyName={pickupFrequencyName} />
                        </Suspense>
                    )}
                </TabsContent>
            </Tabs>

            <ResponsiveDialog
                open={!!detailTarget || !!deepLink}
                onOpenChange={(open) => {
                    if (open) return;
                    setDetailTarget(null);
                    setDeepLink(null);
                }}
            >
                <ResponsiveDialogContent size="detail" className="max-h-[88vh] w-full overflow-y-auto">
                    {(detailTarget || deepLink) && (
                        <WasteRequestDetail
                            key={detailTarget?.id ?? deepLink?.id}
                            wasteRequestId={(detailTarget?.id ?? deepLink?.id) as string}
                            openQuoteOnMount={!detailTarget && !!deepLink?.quote}
                            onDeleted={() => {
                                setDetailTarget(null);
                                setDeepLink(null);
                            }}
                        />
                    )}
                </ResponsiveDialogContent>
            </ResponsiveDialog>

            <ResponsiveDialog open={!!assignTarget} onOpenChange={(open) => !open && setAssignTarget(null)}>
                <ResponsiveDialogContent>
                    {assignTarget && (
                        <WasteRequestAssigneeForm
                            wasteRequest={assignTarget}
                            members={membersQuery.data ?? []}
                            onDone={() => setAssignTarget(null)}
                        />
                    )}
                </ResponsiveDialogContent>
            </ResponsiveDialog>

            <ResponsiveDialog open={!!statusTarget} onOpenChange={(open) => !open && setStatusTarget(null)}>
                <ResponsiveDialogContent>
                    {statusTarget && (
                        <WasteRequestStatusForm
                            wasteRequest={statusTarget}
                            onDone={() => setStatusTarget(null)}
                        />
                    )}
                </ResponsiveDialogContent>
            </ResponsiveDialog>

            <ResponsiveDialog open={!!scheduleTarget} onOpenChange={(open) => !open && setScheduleTarget(null)}>
                <ResponsiveDialogContent fixedChrome>
                    {scheduleTarget && (
                        <WasteRequestScheduleForm
                            wasteRequest={scheduleTarget}
                            onDone={() => setScheduleTarget(null)}
                        />
                    )}
                </ResponsiveDialogContent>
            </ResponsiveDialog>

            <ResponsiveDialog
                open={!!bulkAssignTarget}
                onOpenChange={(open) => !open && setBulkAssignTarget(null)}
            >
                <ResponsiveDialogContent>
                    {bulkAssignTarget && (
                        <WasteRequestBulkAssigneeForm
                            wasteRequestIds={bulkAssignTarget}
                            members={membersQuery.data ?? []}
                            onDone={() => setBulkAssignTarget(null)}
                        />
                    )}
                </ResponsiveDialogContent>
            </ResponsiveDialog>
        </AppLayout>
    );
}
