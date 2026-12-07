import { formatDate, formatDateTime } from '@/lib/date-time';
import { Suspense, lazy, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { formatGeneratorList } from '@/components/generators/generators-api';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef, RowSelectionState, VisibilityState } from '@tanstack/react-table';
import { motion } from 'motion/react';
import {
    NIT_DOCUMENT_TYPE_CODE,
    scheduledVehicleCount,
    CLIENT_CREDIT_STUDY_STATUS_LABEL,
    type Client,
    WASTE_REQUEST_DISPLAY_STATUSES,
    WASTE_REQUEST_DISPLAY_STATUS_LABEL,
    resolveWasteRequestDisplayStatus,
    type WasteRequestDisplayStatus,
    canChangeWasteRequestStatus,
    isWasteRequestInProgress,
    type CarteraDecision,
    type Member,
    type TreatmentWithWasteTypes,
    type WasteRequest,
    type WasteRequestStatus,
    type WasteRequestDocument,
    quoteTotalWithVat,
    formatVatRate,
} from '@repo/shared';
import {
    Plus,
    AlertCircle,
    Download,
    Truck,
    Settings,
    CheckCircle2,
    Columns3,
    Trash2,
    CalendarCheck,
    Eye,
    Pencil,
    UserRound,
    ListChecks,
    User,
    Package,
    Wallet,
    CalendarClock,
    MessageSquare,
    AlertTriangle,
    History,
    FileText,
    type LucideIcon,
    RefreshCw,
    Settings2,
    MoreHorizontal,
    ShieldCheck,
    XCircle,
    DollarSign,
} from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../lib/api-client';
import { requirePermission } from '../lib/route-guards';
import { useHasModule, usePermissions } from '../lib/permissions';
import { useBusinessTerms } from '../lib/business-terms';
import { useOnlineStatus } from '../hooks/use-online-status';
import { WASTE_REQUEST_CATALOG_CODES, useParametersForType } from '../lib/waste-request-catalogs';
import { useAxleConfigurations } from '../lib/axle-configurations';
import { WasteTypeSelect } from '../components/WasteTypeSelect';
import { AppLayout } from '../components/AppLayout';
import { DataTable } from '../components/data-table';
import { TruncatedText } from '../components/truncated-text';
const PickupRequestsMap = lazy(() =>
    import('../components/PickupRequestsMap').then((m) => ({ default: m.PickupRequestsMap })),
);
import { DocumentViewerDialog } from '../components/DocumentViewerDialogLazy';
import { WasteRequestDocumentsPanel } from '../components/WasteRequestDocumentsPanel';
import { wasteRequestsQueryKey } from '../components/forms/WasteRequestForm';
import { WasteRequestStatusForm } from '../components/forms/WasteRequestStatusForm';
import { WasteRequestCarteraDecisionForm } from '../components/forms/WasteRequestCarteraDecisionForm';
import { WasteRequestQuoteForm } from '../components/forms/WasteRequestQuoteForm';
import { WasteRequestScheduleForm } from '../components/forms/WasteRequestScheduleForm';
import { WasteRequestVehiclesSection } from '../components/WasteRequestVehiclesSection';
import { WasteRequestProgressInline, WasteRequestProgressSection } from '../components/WasteRequestProgressSection';
import { WasteRequestDeliveryProposalsSection } from '../components/WasteRequestDeliveryProposalsSection';
import { WasteRequestEditForm } from '../components/forms/WasteRequestEditForm';
import { WasteRequestAssigneeForm } from '../components/forms/WasteRequestAssigneeForm';
import { WasteRequestBulkAssigneeForm } from '../components/forms/WasteRequestBulkAssigneeForm';
import { Button } from '../components/ui/button';
import { Badge } from '../components/ui/badge';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Checkbox } from '../components/ui/checkbox';
import { Skeleton } from '../components/ui/skeleton';
import { Alert, AlertDescription } from '../components/ui/alert';
import { Card } from '../components/ui/card';
import { fadeUp, staggerContainer } from '../lib/motion';
import { formatDateOnly } from '../lib/date-only';
import { DialogHeader, DialogTitle } from '../components/ui/dialog';
import { ResponsiveDialog, ResponsiveDialogContent } from '@/components/responsive-dialog';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '../components/ui/tabs';
import { PagedTabsList } from '../components/PagedTabsList';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '../components/ui/select';
import {
    DropdownMenu,
    DropdownMenuCheckboxItem,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '../components/ui/dropdown-menu';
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
import { WasteRequestOverdueBadge, WasteRequestStatusBadge } from '../components/waste-request-status-badge';
import { RowActions } from '../components/row-actions';


type WasteRequestsSearch = {
    solicitud?: string;
    cotizar?: boolean;
};

export const Route = createFileRoute('/orders')({
    validateSearch: (search: Record<string, unknown>): WasteRequestsSearch => ({
        solicitud:
            typeof search.solicitud === 'string' && search.solicitud.trim() ? search.solicitud : undefined,
        cotizar: search.cotizar === true || search.cotizar === 'true' ? true : undefined,
    }),
    beforeLoad: async ({ context }) => {
        await requirePermission(context.queryClient, 'wasteRequest');
    },
    component: WasteRequestsPage,
});

const STATUS_COLUMNS: WasteRequestDisplayStatus[] = WASTE_REQUEST_DISPLAY_STATUSES;

const DEFAULT_HIDDEN_STATUSES: WasteRequestDisplayStatus[] = ['BLOQUEADA', 'CERRADA', 'RECHAZADA'];

const HIDDEN_COLUMNS_STORAGE_KEY = 'waste-requests-kanban-hidden-columns';

function loadHiddenColumns(): Set<WasteRequestDisplayStatus> {
    try {
        const raw = localStorage.getItem(HIDDEN_COLUMNS_STORAGE_KEY);
        if (!raw) return new Set(DEFAULT_HIDDEN_STATUSES);
        const parsed = JSON.parse(raw) as WasteRequestDisplayStatus[];
        return new Set(parsed.filter((s) => STATUS_COLUMNS.includes(s)));
    } catch {
        return new Set(DEFAULT_HIDDEN_STATUSES);
    }
}

const LIST_COLUMN_VISIBILITY_STORAGE_KEY = 'waste-requests-list-column-visibility';

function loadListColumnVisibility(): VisibilityState {
    try {
        const raw = localStorage.getItem(LIST_COLUMN_VISIBILITY_STORAGE_KEY);
        return raw ? (JSON.parse(raw) as VisibilityState) : {};
    } catch {
        return {};
    }
}

const BOARD_LIMIT = 500;

const STATUS_FILTER_ALL = '__ALL__';

type StatusFilterValue = WasteRequestDisplayStatus | typeof STATUS_FILTER_ALL;

const STATUS_FILTER_OPTIONS: { label: string; value: StatusFilterValue }[] = [
    { label: 'Todos los estados', value: STATUS_FILTER_ALL },
    ...STATUS_COLUMNS.map((status) => ({
        label: WASTE_REQUEST_DISPLAY_STATUS_LABEL[status],
        value: status as StatusFilterValue,
    })),
];

const FILTER_ALL = '__ALL__';

const CARTERA_FROZEN_STATUSES: WasteRequest['status'][] = ['CERRADA', 'RECHAZADA'];

const carteraDateTimeFormatter = new Intl.DateTimeFormat('es-CO', {
    timeZone: 'America/Bogota',
    dateStyle: 'medium',
    timeStyle: 'short',
});

type ClientStatusFilterValue = 'NEW' | 'EXISTING' | typeof FILTER_ALL;

const CLIENT_STATUS_FILTER_OPTIONS: { label: string; value: ClientStatusFilterValue }[] = [
    { label: 'Todos los clientes', value: FILTER_ALL },
    { label: 'Cliente nuevo', value: 'NEW' },
    { label: 'Cliente existente', value: 'EXISTING' },
];

type RequiresTransportFilterValue = 'YES' | 'NO' | typeof FILTER_ALL;

const REQUIRES_TRANSPORT_FILTER_OPTIONS: { label: string; value: RequiresTransportFilterValue }[] = [
    { label: 'Todas', value: FILTER_ALL },
    { label: 'Sí', value: 'YES' },
    { label: 'No', value: 'NO' },
];

type WasteRequestsResponse = { items: WasteRequest[]; total: number };

const currencyFormatter = new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
});

function buildListPath(
    search: string,
    statusFilter: StatusFilterValue,
    treatmentFilter: string,
    wasteTypeFilter: string,
    clientStatusFilter: ClientStatusFilterValue,
    assignedMemberFilter: string,
    requiresTransportFilter: RequiresTransportFilterValue,
    overdueOnly: boolean,
    readyToCloseOnly: boolean,
) {
    const params = new URLSearchParams();
    if (requiresTransportFilter !== FILTER_ALL)
        params.set('requiresTransport', requiresTransportFilter === 'YES' ? 'true' : 'false');
    if (search) params.set('search', search);
    if (statusFilter !== STATUS_FILTER_ALL) params.set('status', statusFilter);
    if (treatmentFilter !== FILTER_ALL) params.set('treatmentId', treatmentFilter);
    if (wasteTypeFilter !== FILTER_ALL) params.set('wasteTypeId', wasteTypeFilter);
    if (clientStatusFilter !== FILTER_ALL) params.set('clientStatus', clientStatusFilter);
    if (assignedMemberFilter !== FILTER_ALL) params.set('assignedMemberId', assignedMemberFilter);
    if (overdueOnly) params.set('overdue', 'true');
    if (readyToCloseOnly) params.set('readyToClose', 'true');
    const qs = params.toString();
    return `/api/waste-requests${qs ? `?${qs}` : ''}`;
}

function buildBoardPath(search: string) {
    const qs = search ? `?search=${encodeURIComponent(search)}` : '';
    return `/api/waste-requests?limit=${BOARD_LIMIT}${qs ? `&${qs.slice(1)}` : ''}`;
}

function buildExportPath(search: string, statusFilter: StatusFilterValue) {
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    if (statusFilter !== STATUS_FILTER_ALL) params.set('status', statusFilter);
    const qs = params.toString();
    return `${import.meta.env.VITE_API_URL}/api/waste-requests/export${qs ? `?${qs}` : ''}`;
}

function WasteRequestsPage() {
    const { can } = usePermissions();
    const terms = useBusinessTerms();
    const isOnline = useOnlineStatus();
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
    const [hiddenStatuses, setHiddenStatuses] = useState<Set<WasteRequestDisplayStatus>>(loadHiddenColumns);
    const [detailTarget, setDetailTarget] = useState<WasteRequest | null>(null);
    const routeSearch = Route.useSearch();
    const navigateRoute = Route.useNavigate();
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

    function toggleStatus(status: WasteRequestDisplayStatus) {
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

    const hiddenWithRequests = STATUS_COLUMNS.filter(
        (status) =>
            hiddenStatuses.has(status) &&
            boardRequests?.some((wr) => resolveWasteRequestDisplayStatus(wr) === status),
    );
    const visibleColumns = STATUS_COLUMNS.filter((status) => !hiddenStatuses.has(status));
    const carteraPendingRequests =
        boardRequests?.filter((wr) => wr.status === 'BLOQUEADA' && wr.carteraHasOverdue === true) ??
        [];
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
                                    {hiddenStatuses.size > 0 && (
                                        <Badge variant="secondary" className="ml-1">
                                            {hiddenStatuses.size} ocultas
                                        </Badge>
                                    )}
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-64">
                                <DropdownMenuLabel>Estados visibles</DropdownMenuLabel>
                                <DropdownMenuSeparator />
                                {STATUS_COLUMNS.map((status) => (
                                    <DropdownMenuCheckboxItem
                                        key={status}
                                        checked={!hiddenStatuses.has(status)}
                                        onSelect={(e) => e.preventDefault()}
                                        onCheckedChange={() => toggleStatus(status)}
                                    >
                                        {WASTE_REQUEST_DISPLAY_STATUS_LABEL[status]}
                                    </DropdownMenuCheckboxItem>
                                ))}
                            </DropdownMenuContent>
                        </DropdownMenu>
                    )}
                    {can('wasteRequest', 'export') &&
                        (isOnline ? (
                            <Button variant="outline" size="sm" asChild>
                                <a
                                    href={buildExportPath(search, statusFilter)}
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
                                    Nueva solicitud
                                </Link>
                            </Button>
                        ) : (
                            <Button disabled>
                                <Plus />
                                Nueva solicitud
                            </Button>
                        ))}
                </div>
            </div>

            <Tabs value={tab} onValueChange={(v) => setTab(v as 'listado' | 'tablero' | 'mapa')}>
                <TabsList variant={"line"}>
                    <TabsTrigger value="listado">Listado</TabsTrigger>
                    <TabsTrigger value="tablero">Tablero</TabsTrigger>
                    <TabsTrigger value="mapa">Mapa</TabsTrigger>
                </TabsList>
                

                <TabsContent value="listado" className="flex flex-col gap-4 py-2">
                    <WasteRequestsListFilters
                        search={search}
                        onSearchChange={setSearch}
                        statusFilter={statusFilter}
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
                        <div className="flex flex-col gap-2">
                            <Skeleton className="h-10 w-full" />
                            <Skeleton className="h-10 w-full" />
                            <Skeleton className="h-10 w-full" />
                        </div>
                    )}

                    {!listQuery.isPending && (!listRequests || listRequests.length === 0) && (
                        <p className="py-8 text-center text-sm text-muted-foreground">
                            {search || statusFilter !== STATUS_FILTER_ALL
                                ? 'Ninguna solicitud coincide con los filtros.'
                                : 'Todavía no hay solicitudes.'}
                        </p>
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
                        <Input
                            id="filter-search-board"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Ej. RCH-00001"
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
                        <div className="flex gap-4">
                            <Skeleton className="h-96 w-72 shrink-0" />
                            <Skeleton className="h-96 w-72 shrink-0" />
                            <Skeleton className="h-96 w-72 shrink-0" />
                            <Skeleton className="h-96 w-72 shrink-0" />
                        </div>
                    )}

                    {!boardQuery.isPending && (!boardRequests || boardRequests.length === 0) && (
                        <p className="py-8 text-center text-sm text-muted-foreground">
                            {search ? 'Ninguna solicitud coincide con la búsqueda.' : 'Todavía no hay solicitudes.'}
                        </p>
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
                                            next.delete('BLOQUEADA');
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
                                        ? `Hay solicitudes en "${WASTE_REQUEST_DISPLAY_STATUS_LABEL[hiddenWithRequests[0]]}", que está oculta.`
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
                            {visibleColumns.map((status) => {
                                const columnRequests = boardRequests.filter(
                                    (wr) => resolveWasteRequestDisplayStatus(wr) === status,
                                );
                                return (
                                    <div key={status} className="flex w-72 shrink-0 flex-col gap-3">
                                        <div className="flex items-center justify-between px-1">
                                            <div className="flex items-center gap-2">
                                                <WasteRequestStatusBadge status={status} />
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
                        <Input
                            id="filter-search-map"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Ej. RCH-00001"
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
                        <p className="py-8 text-center text-sm text-muted-foreground">
                            Ninguna solicitud con transporte tiene una ubicación marcada todavía.
                        </p>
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

function WasteRequestsListFilters({
    search,
    onSearchChange,
    statusFilter,
    onStatusFilterChange,
    treatmentFilter,
    onTreatmentFilterChange,
    treatments,
    wasteTypeFilter,
    onWasteTypeFilterChange,
    clientStatusFilter,
    onClientStatusFilterChange,
    assignedMemberFilter,
    onAssignedMemberFilterChange,
    members,
    requiresTransportFilter,
    onRequiresTransportFilterChange,
    overdueOnly,
    onOverdueOnlyChange,
    readyToCloseOnly,
    onReadyToCloseOnlyChange,
}: {
    search: string;
    onSearchChange: (value: string) => void;
    statusFilter: StatusFilterValue;
    onStatusFilterChange: (value: StatusFilterValue) => void;
    treatmentFilter: string;
    onTreatmentFilterChange: (value: string) => void;
    treatments: TreatmentWithWasteTypes[] | undefined;
    wasteTypeFilter: string;
    onWasteTypeFilterChange: (value: string) => void;
    clientStatusFilter: ClientStatusFilterValue;
    onClientStatusFilterChange: (value: ClientStatusFilterValue) => void;
    assignedMemberFilter: string;
    onAssignedMemberFilterChange: (value: string) => void;
    members: Member[] | undefined;
    requiresTransportFilter: RequiresTransportFilterValue;
    onRequiresTransportFilterChange: (value: RequiresTransportFilterValue) => void;
    overdueOnly: boolean;
    onOverdueOnlyChange: (value: boolean) => void;
    readyToCloseOnly: boolean;
    onReadyToCloseOnlyChange: (value: boolean) => void;
}) {
    const terms = useBusinessTerms();
    return (
        <div className="@container w-full">
        <div className="flex flex-col gap-4 @sm:grid @sm:grid-cols-3 @sm:items-end @7xl:flex @7xl:flex-row @7xl:flex-wrap @7xl:items-end">
            <div className="grid gap-2 @sm:order-1 @sm:w-full @7xl:order-0 @7xl:w-auto @7xl:max-w-xs @7xl:grow">
                <Label htmlFor="filter-search-list">Buscar por ID, Solicitante o Documento</Label>
                <Input
                    id="filter-search-list"
                    value={search}
                    onChange={(e) => onSearchChange(e.target.value)}
                    placeholder="Ej. RCH-00001"
                />
            </div>
            <div className="grid gap-2 @sm:order-4 @sm:w-full @7xl:order-0 @7xl:w-56">
                <Label htmlFor="filter-status">Estado</Label>
                <Select
                    value={statusFilter}
                    onValueChange={(v) => onStatusFilterChange(v as StatusFilterValue)}
                >
                    <SelectTrigger id="filter-status" className="w-full">
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        {STATUS_FILTER_OPTIONS.map((option) => (
                            <SelectItem key={option.value} value={option.value}>
                                {option.label}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            </div>
            {terms.wasteEnabled && (
            <div className="grid gap-2 @sm:order-2 @sm:w-full @7xl:order-0 @7xl:w-56">
                <Label htmlFor="filter-treatment">Tratamiento</Label>
                <Select value={treatmentFilter} onValueChange={onTreatmentFilterChange}>
                    <SelectTrigger id="filter-treatment" className="w-full">
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value={FILTER_ALL}>Todos los tratamientos</SelectItem>
                        {treatments?.map((t) => (
                            <SelectItem key={t.id} value={t.id}>
                                {t.name}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            </div>
            )}
            <div className="grid gap-2 @sm:order-5 @sm:w-full @7xl:order-0 @7xl:w-56">
                <Label htmlFor="filter-waste-type">Tipo de {terms.item}</Label>
                <WasteTypeSelect
                    id="filter-waste-type"
                    value={wasteTypeFilter === FILTER_ALL ? '' : wasteTypeFilter}
                    onChange={(id) => onWasteTypeFilterChange(id || FILTER_ALL)}
                    clearLabel={`Todos los tipos de ${terms.item}`}
                    searchPlaceholder={`Buscar tipo de ${terms.item}…`}
                    showClassification={terms.wasteEnabled}
                />
            </div>
            <div className="grid gap-2 @sm:order-3 @sm:w-full @7xl:order-0 @7xl:w-56">
                <Label htmlFor="filter-client-status">Cliente</Label>
                <Select
                    value={clientStatusFilter}
                    onValueChange={(v) => onClientStatusFilterChange(v as ClientStatusFilterValue)}
                >
                    <SelectTrigger id="filter-client-status" className="w-full">
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        {CLIENT_STATUS_FILTER_OPTIONS.map((option) => (
                            <SelectItem key={option.value} value={option.value}>
                                {option.label}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            </div>
            <div className="grid gap-2 @sm:order-6 @sm:w-full @7xl:order-0 @7xl:w-56">
                <Label htmlFor="filter-assigned-member">Comercial</Label>
                <Select
                    value={assignedMemberFilter}
                    onValueChange={onAssignedMemberFilterChange}
                >
                    <SelectTrigger id="filter-assigned-member" className="w-full">
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value={FILTER_ALL}>Todos los comerciales</SelectItem>
                        {members?.map((m) => (
                            <SelectItem key={m.id} value={m.id}>
                                {m.user.name}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            </div>
            <div className="grid gap-2 @sm:order-7 @sm:w-full @7xl:order-0 @7xl:w-44">
                <Label htmlFor="filter-requires-transport">Requiere vehículo</Label>
                <Select
                    value={requiresTransportFilter}
                    onValueChange={(v) => onRequiresTransportFilterChange(v as RequiresTransportFilterValue)}
                >
                    <SelectTrigger id="filter-requires-transport" className="w-full">
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        {REQUIRES_TRANSPORT_FILTER_OPTIONS.map((option) => (
                            <SelectItem key={option.value} value={option.value}>
                                {option.label}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            </div>
            <div className="flex min-h-9 items-center gap-2 @sm:order-8 @7xl:order-0">
                <Checkbox
                    id="filter-overdue"
                    checked={overdueOnly}
                    onCheckedChange={(checked) => onOverdueOnlyChange(checked === true)}
                />
                <Label htmlFor="filter-overdue">Solo atrasadas</Label>
            </div>
            <div className="flex min-h-9 items-center gap-2 @sm:order-9 @7xl:order-0">
                <Checkbox
                    id="filter-ready-to-close"
                    checked={readyToCloseOnly}
                    onCheckedChange={(checked) => onReadyToCloseOnlyChange(checked === true)}
                />
                <Label htmlFor="filter-ready-to-close">Listas para cerrar</Label>
            </div>
        </div>
        </div>
    );
}

function WasteRequestsTable({
    requests,
    wasteTypesName,
    quantitiesText,
    documentValue,
    pickupFrequencyName,
    onOpenDetail,
    onAssign,
    onChangeStatus,
    onSchedule,
    onBulkAssign,
    filterKey,
    emptyMessage,
}: {
    requests: WasteRequest[];
    wasteTypesName: (wr: WasteRequest) => string;
    quantitiesText: (wr: WasteRequest) => string;
    documentValue: (wr: WasteRequest) => string;
    pickupFrequencyName: (id: string | null) => string;
    onOpenDetail: (wr: WasteRequest) => void;
    onAssign: (wr: WasteRequest) => void;
    onChangeStatus: (wr: WasteRequest) => void;
    onSchedule: (wr: WasteRequest) => void;
    onBulkAssign: (ids: string[]) => void;
    filterKey: string;
    emptyMessage: string;
}) {
    const { can, role, memberId } = usePermissions();
    const quotesEnabled = useHasModule('QUOTES');
    const terms = useBusinessTerms();
    const navigate = useNavigate();
    const [selectionMode, setSelectionMode] = useState(false);
    const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
    const [columnVisibility, setColumnVisibility] = useState<VisibilityState>(loadListColumnVisibility);

    useEffect(() => {
        setRowSelection({});
    }, [filterKey]);

    useEffect(() => {
        try {
            localStorage.setItem(LIST_COLUMN_VISIBILITY_STORAGE_KEY, JSON.stringify(columnVisibility));
        } catch {
            return;
        }
    }, [columnVisibility]);

    const selectedIds = Object.keys(rowSelection).filter((id) => rowSelection[id]);

    const canEditWasteRequest = (wr: WasteRequest) =>
        can('wasteRequest', 'update') &&
        ((role?.split(',').includes('admin') ?? false) || wr.assignedMember?.id === memberId);

    const canChangeStatus = (wr: WasteRequest) =>
        can('wasteRequest', 'update') && canChangeWasteRequestStatus(wr.status, { quotesEnabled });

    const canConfirmScheduling = (wr: WasteRequest) =>
        isWasteRequestInProgress(wr.status) &&
        wr.requiresTransport &&
        wr.pendienteDeProgramacion &&
        can('wasteRequest', 'update');

    const columns = useMemo<ColumnDef<WasteRequest>[]>(() => {
        return [{
                id: 'actions',
                header: 'Acciones',
                cell: ({ row }) => (
                    <RowActions
                        label="Acciones de la solicitud"
                        items={[
                            ...(canConfirmScheduling(row.original)
                                ? [
                                      {
                                          label: 'Programar',
                                          icon: CalendarCheck,
                                          onSelect: () => onSchedule(row.original),
                                      },
                                  ]
                                : []),
                            ...(can('wasteRequest', 'read')
                                ? [
                                      {
                                          label: 'Detalles',
                                          icon: Eye,
                                          onSelect: () => onOpenDetail(row.original),
                                      },
                                  ]
                                : []),
                            ...(can('wasteRequest', 'assignMember')
                                ? [
                                      {
                                          label: 'Asignar',
                                          icon: UserRound,
                                          onSelect: () => onAssign(row.original),
                                      },
                                  ]
                                : []),
                            ...(canChangeStatus(row.original)
                                ? [
                                      {
                                          label: 'Estado',
                                          icon: CheckCircle2,
                                          onSelect: () => onChangeStatus(row.original),
                                      },
                                  ]
                                : []),
                            ...(canEditWasteRequest(row.original)
                                ? [
                                      {
                                          label: 'Editar',
                                          icon: Pencil,
                                          onSelect: () => {
                                              navigate({
                                                  to: '/orders/$id/edit',
                                                  params: { id: row.original.id },
                                              });
                                          },
                                      },
                                  ]
                                : []),
                        ]}
                    />
                ),
            },
            {
                accessorKey: 'folio',
                header: 'ID Solicitud',
                meta: { mobile: 'subtitle' },
                cell: ({ row }) => (
                    <TruncatedText
                        value={row.original.folio}
                        width="max-w-40"
                        className="font-mono text-xs"
                    />
                ),
            },
            {
                accessorKey: 'status',
                header: 'Estado',
                cell: ({ row }) => (
                    <div className="flex flex-wrap items-center gap-1">
                        <WasteRequestStatusBadge
                            status={row.original.status}
                            pendienteDeProgramacion={row.original.pendienteDeProgramacion}
                            clientSiesaVerified={row.original.clientSiesaVerified}
                            carteraCheckFailed={row.original.carteraCheckFailed}
                        />
                        <WasteRequestOverdueBadge overdue={row.original.overdue} requiresTransport={row.original.requiresTransport} />
                        <WasteRequestProgressInline wasteRequest={row.original} />
                    </div>
                ),
            },
            {
                accessorKey: 'tariffValue',
                header: 'Tarifa',
                cell: ({ row }) => {
                    const value = row.original.tariffValue ?? row.original.quotedValue;
                    return value !== null ? currencyFormatter.format(value) : '—';
                },
            },
            {
                accessorKey: 'requesterName',
                header: 'Solicitante / Razón social',
                meta: { mobile: 'title' },
                cell: ({ row }) => (
                    <TruncatedText
                        value={row.original.requesterName}
                        width="max-w-55"
                        className="font-medium"
                    />
                ),
            },
            {
                id: 'document',
                header: 'Documento',
                cell: ({ row }) => (
                    <TruncatedText
                        value={documentValue(row.original)}
                        width="max-w-40"
                        className="font-mono text-xs text-muted-foreground"
                    />
                ),
            },
            {
                id: 'wasteTypes',
                header: `Tipo de ${terms.item}`,
                cell: ({ row }) => (
                    <TruncatedText
                        value={wasteTypesName(row.original)}
                        width="max-w-45"
                        className="text-muted-foreground"
                    />
                ),
            },
            {
                id: 'quantities',
                header: 'Cantidad',
                cell: ({ row }) => (
                    <TruncatedText
                        value={quantitiesText(row.original)}
                        width="max-w-32"
                        className="text-muted-foreground"
                    />
                ),
            },
            {
                accessorKey: 'requiresTransport',
                header: 'Requiere vehículo',
                cell: ({ row }) => (
                    <Badge variant={row.original.requiresTransport ? 'default' : 'secondary'}>
                        {row.original.requiresTransport ? 'Sí' : 'No'}
                    </Badge>
                ),
            },
            {
                id: 'pickupFrequency',
                header: 'Frecuencia',
                cell: ({ row }) => (
                    <TruncatedText
                        value={pickupFrequencyName(row.original.pickupFrequencyId)}
                        width="max-w-45"
                        className="text-muted-foreground"
                    />
                ),
            },
            {
                id: 'schedule',
                header: 'Programación',
                cell: ({ row }) => {
                    const next = row.original.nextService;
                    const vehicles = scheduledVehicleCount(row.original.services);
                    if (!next) {
                        return (
                            <span className="text-muted-foreground">
                                {vehicles > 0 ? `${vehicles} ${vehicles === 1 ? 'vehículo' : 'vehículos'}` : '—'}
                            </span>
                        );
                    }
                    const others = vehicles - 1;
                    return (
                        <TruncatedText
                            value={`${formatDateOnly(next.serviceDate)}${next.pickupTime ? ` ${next.pickupTime}` : ''} · ${next.vehiclePlate ?? '—'}${others > 0 ? ` +${others} ${others === 1 ? 'vehículo' : 'vehículos'}` : ''}`}
                            width="max-w-55"
                            className="text-muted-foreground"
                        />
                    );
                },
            },
            {
                id: 'assignedMember',
                header: 'Comercial',
                cell: ({ row }) => (
                    <TruncatedText
                        value={row.original.assignedMember?.user.name}
                        width="max-w-45"
                        className="text-muted-foreground"
                    />
                ),
            },
            {
                accessorKey: 'submittedAt',
                header: 'Fecha de solicitud',
                cell: ({ row }) => formatDate(row.original.submittedAt),
            },
            
        ];
    }, [
        can,
        role,
        memberId,
        terms.item,
        wasteTypesName,
        quantitiesText,
        documentValue,
        pickupFrequencyName,
        onOpenDetail,
        onAssign,
        onChangeStatus,
        onSchedule,
        navigate,
    ]);

    const canBulkAssign = can('wasteRequest', 'assignMember');

    const hideableColumns = columns.filter(
        (column): column is ColumnDef<WasteRequest> & { header: string } =>
            typeof column.header === 'string' && column.id !== 'actions',
    );
    const columnKey = (column: ColumnDef<WasteRequest>) =>
        column.id ?? ('accessorKey' in column ? String(column.accessorKey) : '');
    const hiddenCount = hideableColumns.filter((column) => columnVisibility[columnKey(column)] === false).length;

    return (
        <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <Button type="button" variant="outline" size="sm">
                            <Columns3 />
                            Columnas{hiddenCount > 0 ? ` (${hiddenCount} ocultas)` : ''}
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start" className="w-56">
                        <DropdownMenuLabel>Columnas visibles</DropdownMenuLabel>
                        <DropdownMenuSeparator />
                        {hideableColumns.map((column) => {
                            const key = columnKey(column);
                            return (
                                <DropdownMenuCheckboxItem
                                    key={key}
                                    checked={columnVisibility[key] !== false}
                                    onSelect={(e) => e.preventDefault()}
                                    onCheckedChange={(checked) =>
                                        setColumnVisibility((prev) => ({ ...prev, [key]: checked === true }))
                                    }
                                >
                                    {column.header}
                                </DropdownMenuCheckboxItem>
                            );
                        })}
                        {hiddenCount > 0 && (
                            <>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem onSelect={() => setColumnVisibility({})}>
                                    Mostrar todas
                                </DropdownMenuItem>
                            </>
                        )}
                    </DropdownMenuContent>
                </DropdownMenu>
            {canBulkAssign && (
                <>
                    <Button
                        type="button"
                        variant={selectionMode ? 'secondary' : 'outline'}
                        size="sm"
                        onClick={() => {
                            setSelectionMode((v) => !v);
                            setRowSelection({});
                        }}
                    >
                        <ListChecks />
                        {selectionMode ? 'Salir de selección' : 'Seleccionar solicitudes'}
                    </Button>
                    {selectionMode && (
                        <div className="flex items-center gap-2 text-sm text-muted-foreground">
                            <span>
                                {selectedIds.length === 1
                                    ? '1 solicitud seleccionada'
                                    : `${selectedIds.length} solicitudes seleccionadas`}
                            </span>
                            <Button
                                type="button"
                                size="sm"
                                disabled={selectedIds.length === 0}
                                onClick={() => onBulkAssign(selectedIds)}
                            >
                                <UserRound />
                                Asignar responsable
                            </Button>
                            <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => {
                                    setSelectionMode(false);
                                    setRowSelection({});
                                }}
                            >
                                Cancelar
                            </Button>
                        </div>
                    )}
                </>
            )}
            </div>
            <DataTable
                columns={columns}
                data={requests}
                enableColumnFilters={false}
                emptyMessage={emptyMessage}
                enableRowSelection={selectionMode}
                rowSelection={rowSelection}
                onRowSelectionChange={setRowSelection}
                columnVisibility={columnVisibility}
                onColumnVisibilityChange={setColumnVisibility}
                getRowId={(wr) => wr.id}
            />
        </div>
    );
}

function WasteRequestFlags({
    wasteRequest: wr,
    className = 'flex flex-wrap gap-1',
}: {
    wasteRequest: WasteRequest;
    className?: string;
}) {
    return (
        <div className={className}>
            <WasteRequestOverdueBadge overdue={wr.overdue} requiresTransport={wr.requiresTransport} />
            <Badge
                variant="outline"
                className={
                    wr.clientSiesaVerified
                        ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                        : 'border-primary/30 bg-primary/15 text-primary'
                }
            >
                {wr.clientSiesaVerified ? 'Existente' : 'Nuevo'}
            </Badge>
            {wr.carteraHasOverdue === true && <Badge variant="destructive">Cartera</Badge>}
            {wr.carteraOverdueApproved && (
                <Badge variant="outline" className="border-amber-500/30 bg-amber-500/15 text-amber-700 dark:text-amber-400">
                    Aprobada con cartera
                </Badge>
            )}
            {wr.assignedMember && (
                <Badge variant="outline" className="border-sky-500/30 bg-sky-500/15 text-sky-700 dark:text-sky-400">
                    Asignada a {wr.assignedMember.user.name}
                </Badge>
            )}
            {wr.docsPendientes && <Badge variant="destructive">Docs pendientes</Badge>}
        </div>
    );
}

function WasteRequestDetail({
    wasteRequestId,
    openQuoteOnMount = false,
    onDeleted,
}: {
    wasteRequestId: string;
    openQuoteOnMount?: boolean;
    onDeleted: () => void;
}) {
    const { can, role, memberId } = usePermissions();
    const quotesEnabled = useHasModule('QUOTES');
    const queryClient = useQueryClient();
    const [showStatusForm, setShowStatusForm] = useState(false);
    const [statusPreset, setStatusPreset] = useState<WasteRequestStatus | undefined>(undefined);
    const [showQuoteForm, setShowQuoteForm] = useState(openQuoteOnMount);
    const [quoteReviewing, setQuoteReviewing] = useState(false);
    const [showScheduleForm, setShowScheduleForm] = useState(false);
    const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
    const [carteraDecision, setCarteraDecision] = useState<CarteraDecision['decision'] | null>(
        null,
    );
    const [editMode, setEditMode] = useState(false);
    const [showAssigneeForm, setShowAssigneeForm] = useState(false);
    const [activeDetailTab, setActiveDetailTab] = useState('solicitante');

    const { data: wasteRequest } = useQuery({
        queryKey: ['waste-request', wasteRequestId],
        queryFn: () => apiClient.get<WasteRequest>(`/api/waste-requests/${wasteRequestId}`),
    });

    const { data: members } = useQuery({
        queryKey: ['members', { role: 'comercial' }],
        queryFn: () => apiClient.get<Member[]>('/api/members?role=comercial'),
    });

    const [viewingDocument, setViewingDocument] = useState<WasteRequestDocument | null>(null);

    const revalidate = useMutation({
        mutationFn: () =>
            apiClient.patch<WasteRequest>(`/api/waste-requests/${wasteRequestId}/revalidate-client`, {}),
        onSuccess: async () => {
            await queryClient.invalidateQueries({ queryKey: wasteRequestsQueryKey });
            await queryClient.invalidateQueries({ queryKey: ['waste-request', wasteRequestId] });
            toast.success('Cliente validado, la solicitud avanzó.');
        },
        onError: (error) =>
            toast.error((error as ApiError).message ?? 'No se pudo revalidar el cliente.'),
    });

    const refreshTariffs = useMutation({
        mutationFn: () =>
            apiClient.post<WasteRequest>(`/api/waste-requests/${wasteRequestId}/refresh-tariffs`, {}),
        onSuccess: async (result) => {
            queryClient.setQueryData(['waste-request', wasteRequestId], result);
            await queryClient.invalidateQueries({ queryKey: wasteRequestsQueryKey });
        },
        onError: (error) => {
            toast.error(
                error instanceof ApiError && error.message
                    ? `No se pudieron actualizar las tarifas: ${error.message}`
                    : 'No se pudieron actualizar las tarifas de la solicitud.',
            );
        },
    });
    const { mutate: refreshTariffsMutate } = refreshTariffs;

    useEffect(() => {
        if (openQuoteOnMount) refreshTariffsMutate();
    }, [openQuoteOnMount, refreshTariffsMutate]);

    const refreshCartera = useMutation<WasteRequest, Error, { silent: boolean }>({
        mutationFn: () =>
            apiClient.post<WasteRequest>(`/api/waste-requests/${wasteRequestId}/refresh-cartera`, {}),
        onSuccess: async (result, options) => {
            queryClient.setQueryData(['waste-request', wasteRequestId], result);
            await queryClient.invalidateQueries({ queryKey: wasteRequestsQueryKey });
            if (!options.silent) {
                toast[result.carteraCheckFailed ? 'warning' : 'success'](
                    result.carteraCheckFailed
                        ? 'No se pudo verificar la cartera en Siesa.'
                        : 'Cartera verificada.',
                );
            }
        },
        onError: (error, options) => {
            if (!options.silent) {
                toast.error((error as ApiError).message ?? 'No se pudo verificar la cartera.');
            }
        },
    });

    const carteraAutoRefreshedFor = useRef<string | null>(null);
    const canRefreshCartera =
        !!wasteRequest &&
        wasteRequest.clientSiesaVerified &&
        !CARTERA_FROZEN_STATUSES.includes(wasteRequest.status) &&
        can('wasteRequest', 'update');
    const { mutate: refreshCarteraMutate } = refreshCartera;
    useEffect(() => {
        if (!canRefreshCartera || carteraAutoRefreshedFor.current === wasteRequestId) return;
        carteraAutoRefreshedFor.current = wasteRequestId;
        refreshCarteraMutate({ silent: true });
    }, [canRefreshCartera, wasteRequestId, refreshCarteraMutate]);

    const remove = useMutation({
        mutationFn: () => apiClient.delete<WasteRequest>(`/api/waste-requests/${wasteRequestId}`),
        onSuccess: async () => {
            setShowDeleteConfirm(false);
            toast.success('Solicitud eliminada.');
            await queryClient.invalidateQueries({ queryKey: wasteRequestsQueryKey });
            onDeleted();
        },
        onError: (error) =>
            toast.error((error as ApiError).message ?? 'No se pudo eliminar la solicitud.'),
    });

    const documentTypes = useParametersForType(WASTE_REQUEST_CATALOG_CODES.documentType);
    const measurementUnits = useParametersForType(WASTE_REQUEST_CATALOG_CODES.measurementUnit);
    const vehicleTypes = useParametersForType(WASTE_REQUEST_CATALOG_CODES.vehicleType, { includeInactive: true });
    const weighingEnabled = useHasModule('WEIGHING');
    const axleConfigurations = useAxleConfigurations({ enabled: weighingEnabled });
    const pickupFrequencies = useParametersForType(WASTE_REQUEST_CATALOG_CODES.pickupFrequency);

    const nameById = (list: { id: string; name: string }[] | undefined, id: string | null) =>
        id ? (list?.find((p) => p.id === id)?.name ?? id) : '—';
    const { data: creditClient } = useQuery({
        queryKey: ['client', wasteRequest?.clientId],
        queryFn: () => apiClient.get<Client>(`/api/clients/${wasteRequest!.clientId}`),
        enabled: !!wasteRequest && wasteRequest.paymentTerms === 'CREDITO',
    });


    if (!wasteRequest) {
        return (
            <>
                <DialogHeader>
                    <DialogTitle>Cargando…</DialogTitle>
                </DialogHeader>
                <div>
                    <Skeleton className="h-40 w-full" />
                </div>
            </>
        );
    }

    const isCarteraPending =
        wasteRequest.status === 'BLOQUEADA' && wasteRequest.carteraHasOverdue === true;
    const canDecideCartera = isCarteraPending && can('wasteRequest', 'decideCartera');
    const canChangeStatus =
        can('wasteRequest', 'update') && canChangeWasteRequestStatus(wasteRequest.status, { quotesEnabled });
    const canRevalidateClient =
        wasteRequest.status === 'PENDIENTE_CREACION_SIESA' && can('wasteRequest', 'validateClient');
    const isClientRejected = wasteRequest.status === 'RECHAZADA_CLIENTE';
    const canGenerateQuote =
        quotesEnabled &&
        wasteRequest.status === 'PENDIENTE_COTIZACION' &&
        can('wasteRequest', 'update');
    const canConfirmScheduling =
        isWasteRequestInProgress(wasteRequest.status) &&
        wasteRequest.requiresTransport &&
        wasteRequest.pendienteDeProgramacion &&
        can('wasteRequest', 'update');
    const canEditWasteRequest =
        can('wasteRequest', 'update') &&
        ((role?.split(',').includes('admin') ?? false) || wasteRequest.assignedMember?.id === memberId);
    const hasAnyAction =
        canConfirmScheduling ||
        canGenerateQuote ||
        canChangeStatus ||
        canRevalidateClient ||
        canDecideCartera ||
        can('wasteRequest', 'delete') ||
        can('wasteRequest', 'assignMember');

    return (
        <>
            <DialogHeader>
                <DialogTitle>{wasteRequest.folio}</DialogTitle>
                <div className="flex flex-wrap items-start justify-between gap-2 pt-1">
                    <div className="flex min-w-0 flex-col items-start gap-1">
                        <WasteRequestStatusBadge
                            status={wasteRequest.status}
                            pendienteDeProgramacion={wasteRequest.pendienteDeProgramacion}
                            clientSiesaVerified={wasteRequest.clientSiesaVerified}
                            carteraCheckFailed={wasteRequest.carteraCheckFailed}
                        />
                        <WasteRequestFlags
                            wasteRequest={wasteRequest}
                            className="flex flex-col items-start gap-1"
                        />
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        {canEditWasteRequest && (
                            <Button
                                size="sm"
                                variant="outline"
                                onClick={() => setEditMode((v) => !v)}
                            >
                                {editMode ? <Eye /> : <Pencil />}
                                {editMode ? 'Ver detalle' : 'Editar'}
                            </Button>
                        )}
                        {hasAnyAction && (
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button size="sm" variant="outline">
                                    <MoreHorizontal />
                                    Acciones
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="start" className="w-56">
                                {canConfirmScheduling && (
                                    <DropdownMenuItem onSelect={() => setShowScheduleForm(true)}>
                                        <CalendarCheck />
                                        Confirmar programación
                                    </DropdownMenuItem>
                                )}
                                {canGenerateQuote && (
                                    <DropdownMenuItem
                                        onSelect={() => {
                                            setShowQuoteForm(true);
                                            refreshTariffs.mutate();
                                        }}
                                    >
                                        <DollarSign />
                                        Generar cotización
                                    </DropdownMenuItem>
                                )}
                                {canChangeStatus && (
                                    <DropdownMenuItem
                                        onSelect={() => {
                                            setStatusPreset(undefined);
                                            setShowStatusForm(true);
                                        }}
                                    >
                                        <Settings2 />
                                        Cambiar estado
                                    </DropdownMenuItem>
                                )}
                                {canRevalidateClient && (
                                    <DropdownMenuItem
                                        disabled={revalidate.isPending}
                                        onSelect={() => revalidate.mutate()}
                                    > 
                                        <RefreshCw />
                                        {revalidate.isPending ? 'Revalidando…' : 'Revalidar cliente'}
                                    </DropdownMenuItem>
                                )}
                                {can('wasteRequest', 'assignMember') && (
                                    <DropdownMenuItem onSelect={() => setShowAssigneeForm(true)}>
                                        <UserRound />
                                        Asignar responsable
                                    </DropdownMenuItem>
                                )}
                                {canDecideCartera && (
                                    <>
                                        <DropdownMenuSeparator />
                                        <DropdownMenuItem onSelect={() => setCarteraDecision('APROBAR')}>
                                            Aprobar continuidad
                                        </DropdownMenuItem>
                                        <DropdownMenuItem
                                            variant="destructive"
                                            onSelect={() => setCarteraDecision('RECHAZAR')}
                                        >
                                            Rechazar continuidad
                                        </DropdownMenuItem>
                                    </>
                                )}
                                {can('wasteRequest', 'delete') && (
                                    <>
                                        <DropdownMenuSeparator />
                                        <DropdownMenuItem
                                            variant="destructive"
                                            onSelect={() => setShowDeleteConfirm(true)}
                                        >
                                            <Trash2 />
                                            Eliminar
                                        </DropdownMenuItem>
                                    </>
                                )}
                            </DropdownMenuContent>
                        </DropdownMenu>
                    )}
                    </div>
                </div>
            </DialogHeader>

            <AlertDialog open={showDeleteConfirm} onOpenChange={setShowDeleteConfirm}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>¿Eliminar la solicitud {wasteRequest.folio}?</AlertDialogTitle>
                        <AlertDialogDescription>
                            Esta acción no se puede deshacer. La solicitud dejará de aparecer en el
                            tablero.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancelar</AlertDialogCancel>
                        <AlertDialogAction disabled={remove.isPending} onClick={() => remove.mutate()}>
                            {remove.isPending ? 'Eliminando…' : 'Eliminar'}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            <ResponsiveDialog open={showStatusForm} onOpenChange={setShowStatusForm}>
                <ResponsiveDialogContent>
                    <WasteRequestStatusForm
                        key={statusPreset ?? 'manual'}
                        wasteRequest={wasteRequest}
                        initialStatus={statusPreset}
                        onDone={() => setShowStatusForm(false)}
                    />
                </ResponsiveDialogContent>
            </ResponsiveDialog>

            <ResponsiveDialog
                open={showQuoteForm && canGenerateQuote && !refreshTariffs.isPending}
                onOpenChange={(open) => {
                    setShowQuoteForm(open);
                    if (!open) setQuoteReviewing(false);
                }}
            >
                <ResponsiveDialogContent size={quoteReviewing ? 'viewer' : 'wide'} fixedChrome>
                    <WasteRequestQuoteForm
                        key={[
                            ...wasteRequest.items.map(
                                (item) => `${item.tarifaResiduoId ?? ''}:${item.tariffValue ?? ''}`,
                            ),
                            `${wasteRequest.tarifaVehiculoId ?? ''}:${wasteRequest.vehicleTariffValue ?? ''}`,
                        ].join('|')}
                        wasteRequest={wasteRequest}
                        onReviewChange={setQuoteReviewing}
                        onDone={() => {
                            setShowQuoteForm(false);
                            setQuoteReviewing(false);
                        }}
                    />
                </ResponsiveDialogContent>
            </ResponsiveDialog>

            <ResponsiveDialog open={showScheduleForm} onOpenChange={setShowScheduleForm}>
                <ResponsiveDialogContent fixedChrome>
                    <WasteRequestScheduleForm
                        wasteRequest={wasteRequest}
                        onDone={() => setShowScheduleForm(false)}
                    />
                </ResponsiveDialogContent>
            </ResponsiveDialog>

            <ResponsiveDialog open={!!carteraDecision} onOpenChange={(open) => !open && setCarteraDecision(null)}>
                <ResponsiveDialogContent>
                    {carteraDecision && (
                        <WasteRequestCarteraDecisionForm
                            wasteRequest={wasteRequest}
                            decision={carteraDecision}
                            onDone={() => setCarteraDecision(null)}
                        />
                    )}
                </ResponsiveDialogContent>
            </ResponsiveDialog>

            <ResponsiveDialog open={showAssigneeForm} onOpenChange={setShowAssigneeForm}>
                <ResponsiveDialogContent>
                    <WasteRequestAssigneeForm
                        wasteRequest={wasteRequest}
                        members={members ?? []}
                        onDone={() => setShowAssigneeForm(false)}
                    />
                </ResponsiveDialogContent>
            </ResponsiveDialog>

            <DocumentViewerDialog
                open={viewingDocument !== null}
                onOpenChange={(open) => !open && setViewingDocument(null)}
                documents={
                    viewingDocument
                        ? [
                              {
                                  uri: `${import.meta.env.VITE_API_URL}/api/waste-requests/${wasteRequestId}/documents/${viewingDocument.id}`,
                                  fileType: viewingDocument.mimeType,
                                  fileName: viewingDocument.originalName,
                              },
                          ]
                        : []
                }
            />

            {isClientRejected && (
                <Alert>
                    <AlertTriangle />
                    <AlertDescription className="flex flex-col gap-3">
                        <span>
                            El cliente rechazó la cotización
                            {wasteRequest.statusReason ? `: ${wasteRequest.statusReason}` : '.'}
                        </span>
                        {canChangeStatus && (
                            <span className="flex flex-wrap gap-2">
                                <Button
                                    size="sm"
                                    onClick={() => {
                                        setStatusPreset('PENDIENTE_COTIZACION');
                                        setShowStatusForm(true);
                                    }}
                                >
                                    Renegociar
                                </Button>
                                <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => {
                                        setStatusPreset('RECHAZADA');
                                        setShowStatusForm(true);
                                    }}
                                >
                                    Cerrar como rechazada
                                </Button>
                            </span>
                        )}
                    </AlertDescription>
                </Alert>
            )}

            {editMode && canEditWasteRequest ? (
                <div className="min-w-0">
                    <WasteRequestEditForm
                        key={String(wasteRequest.updatedAt)}
                        chrome="dialog"
                        wasteRequestId={wasteRequestId}
                        wasteRequest={wasteRequest}
                        onDone={() => setEditMode(false)}
                    />
                </div>
            ) : (
                (() => {
                    const showLogistics = wasteRequest.requiresTransport || wasteRequest.services.length > 0;
                    const showCartera =
                        wasteRequest.carteraHasOverdue !== null ||
                        wasteRequest.carteraCheckFailed === true ||
                        !!wasteRequest.carteraCheckedAt;
                    const carteraFailed = wasteRequest.carteraCheckFailed === true;
                    const showHistorial =
                        !!wasteRequest.observations || showCartera || !!wasteRequest.statusReason;

                    const detailTabs: { id: string; label: string; icon: LucideIcon; content: ReactNode }[] = [
                        {
                            id: 'solicitante',
                            label: 'Solicitante',
                            icon: User,
                            content: (
                                <DetailSection title="Solicitante" icon={User}>
                                    <DetailRow label="Tipo de cliente" value={wasteRequest.clientSiesaVerified ? 'Existente' : 'Nuevo'} />
                                    <div className="flex items-center justify-between gap-4 text-sm">
                                        <div className="flex items-center gap-2">
                                            <span className="text-muted-foreground">Responsable</span>
                                            {can('wasteRequest', 'assignMember') && (
                                                <Button
                                                    size="sm"
                                                    variant="outline"
                                                    className="h-6 gap-1 px-2 text-xs"
                                                    onClick={() => setShowAssigneeForm(true)}
                                                >
                                                    <UserRound className="size-3.5" />
                                                    {wasteRequest.assignedMember ? 'Cambiar' : 'Asignar'}
                                                </Button>
                                            )}
                                        </div>
                                        <span className="text-right font-medium text-foreground">
                                            {wasteRequest.assignedMember?.user.name ?? 'Sin asignar'}
                                        </span>
                                    </div>
                                    <DetailRow label="Tipo de documento" value={nameById(documentTypes.data, wasteRequest.requesterDocumentTypeId)} />
                                    {documentTypes.data?.find((d) => d.id === wasteRequest.requesterDocumentTypeId)?.code ===
                                        NIT_DOCUMENT_TYPE_CODE && (
                                        <DetailRow label="NIT" value={wasteRequest.requesterDocumentNumber} />
                                    )}
                                    <DetailRow label="Número de documento" value={wasteRequest.requesterDocumentNumber} />
                                    {wasteRequest.requesterRut && (
                                        <DetailRow label="RUT" value={wasteRequest.requesterRut} />
                                    )}
                                    <DetailRow label="Nombre" value={wasteRequest.requesterName} />
                                    <DetailRow label="Correo" value={wasteRequest.requesterEmail} />
                                    <DetailRow label="Teléfono" value={wasteRequest.requesterPhone} />
                                    <DetailRow label="Representante legal" value={wasteRequest.legalRepresentative ?? '—'} />
                                    <DetailRow
                                        label="Cédula del representante"
                                        value={
                                            wasteRequest.legalRepresentativeDocument
                                                ? `${wasteRequest.legalRepresentativeDocument}${wasteRequest.legalRepresentativeDocumentPlace ? ` de ${wasteRequest.legalRepresentativeDocumentPlace}` : ''}`
                                                : '—'
                                        }
                                    />
                                    <DetailRow label="Generadores" value={formatGeneratorList(wasteRequest.generators)} />
                                    {wasteRequest.isPublicUtility && (
                                        <DetailRow label="Código NUAP" value={wasteRequest.nuapCode ?? '—'} />
                                    )}
                                </DetailSection>
                            ),
                        },
                        {
                            id: 'residuo',
                            label: 'Residuo',
                            icon: Package,
                            content: (
                                <>
                                    <DetailSection title="Residuos" icon={Package}>
                                        <div className="flex flex-col gap-3">
                                            {wasteRequest.items.map((item, index) => (
                                                <div
                                                    key={index}
                                                    className="flex flex-col gap-1 rounded-lg border border-border p-3"
                                                >
                                                    <div className="flex items-center justify-between gap-2">
                                                        <span className="text-sm font-medium text-foreground">
                                                            {item.wasteType?.name ?? item.wasteTypeId}
                                                        </span>
                                                        {item.lineValue !== null && (
                                                            <span className="text-sm font-semibold text-foreground">
                                                                {currencyFormatter.format(item.lineValue)}
                                                            </span>
                                                        )}
                                                    </div>
                                                    <span className="text-xs text-muted-foreground">
                                                        {item.approximateQuantity} {nameById(measurementUnits.data, item.measurementUnitId)}
                                                        {item.tariffValue !== null &&
                                                            ` · ${currencyFormatter.format(item.tariffValue)} por unidad`}
                                                        {item.listTariffValue !== null &&
                                                            item.tariffValue !== null &&
                                                            item.listTariffValue !== item.tariffValue &&
                                                            ` · negociado (lista ${currencyFormatter.format(item.listTariffValue)})`}
                                                    </span>
                                                </div>
                                            ))}
                                        </div>
                                        {wasteRequest.vehicleTypeId && (
                                            <DetailRow label="Tipo de vehículo" value={nameById(vehicleTypes.data, wasteRequest.vehicleTypeId)} />
                                        )}
                                        {weighingEnabled && (wasteRequest.axleConfigurationId ? (
                                            <DetailRow label="Configuración de ejes" value={axleConfigurations.data?.items.find((c) => c.id === wasteRequest.axleConfigurationId)?.designacion ?? '—'} />
                                        ) : (
                                            wasteRequest.requiresTransport &&
                                            wasteRequest.tripsCount === null && (
                                                <DetailRow label="Configuración de ejes" value="Pendiente: se elige al cotizar" />
                                            )
                                        ))}
                                        {wasteRequest.requiresTransport && (
                                            <DetailRow
                                                label="Tarifa de transporte"
                                                value={
                                                    wasteRequest.tarifaVehiculoId && wasteRequest.vehicleTariffValue !== null
                                                        ? `${currencyFormatter.format(wasteRequest.vehicleTariffValue)} por viaje${wasteRequest.vehicleTypeId ? ` · ${nameById(vehicleTypes.data, wasteRequest.vehicleTypeId)}` : ''}`
                                                        : wasteRequest.vehicleTypeId
                                                          ? `Sin tarifa para ${nameById(vehicleTypes.data, wasteRequest.vehicleTypeId)}`
                                                          : 'Sin tarifa'
                                                }
                                            />
                                        )}
                                    </DetailSection>

                                    {(wasteRequest.tariffValue !== null || wasteRequest.quotedValue !== null || wasteRequest.tripsCount !== null) && (
                                        <DetailSection title="Servicio" icon={Wallet}>
                                            {wasteRequest.tripsCount !== null && (
                                                <DetailRow label="Viajes" value={String(wasteRequest.tripsCount)} />
                                            )}
                                            {wasteRequest.items.some((item) => item.lineValue !== null) && (
                                                <DetailRow
                                                    label="Disposición"
                                                    value={currencyFormatter.format(
                                                        wasteRequest.items.reduce((sum, item) => sum + (item.lineValue ?? 0), 0),
                                                    )}
                                                />
                                            )}
                                            {wasteRequest.transportValue !== null && (
                                                <DetailRow
                                                    label={
                                                        wasteRequest.vehicleTariffValue !== null && wasteRequest.tripsCount !== null
                                                            ? `Transporte (${wasteRequest.tripsCount} × ${currencyFormatter.format(wasteRequest.vehicleTariffValue)}${
                                                                  wasteRequest.listVehicleTariffValue !== null &&
                                                                  wasteRequest.listVehicleTariffValue !== wasteRequest.vehicleTariffValue
                                                                      ? `, negociado; lista ${currencyFormatter.format(wasteRequest.listVehicleTariffValue)}`
                                                                      : ''
                                                              })`
                                                            : 'Transporte'
                                                    }
                                                    value={currencyFormatter.format(wasteRequest.transportValue)}
                                                />
                                            )}
                                            {wasteRequest.tariffValue !== null && (
                                                <DetailRow label="Valor total" value={currencyFormatter.format(wasteRequest.tariffValue)} />
                                            )}
                                            {wasteRequest.quotedValue !== null &&
                                                wasteRequest.tariffValue !== null &&
                                                wasteRequest.quotedValue !== wasteRequest.tariffValue && (
                                                    <DetailRow
                                                        label="Ajuste comercial"
                                                        value={currencyFormatter.format(
                                                            Math.round((wasteRequest.quotedValue - wasteRequest.tariffValue) * 100) / 100,
                                                        )}
                                                    />
                                                )}
                                            {wasteRequest.quotedValue !== null && (
                                                <DetailRow label="Valor cotizado" value={currencyFormatter.format(wasteRequest.quotedValue)} />
                                            )}
                                            {wasteRequest.quoteVatValue != null && (
                                                <>
                                                    <DetailRow label={wasteRequest.quoteVatRate != null ? `IVA (${formatVatRate(wasteRequest.quoteVatRate)}%)` : 'IVA'} value={currencyFormatter.format(wasteRequest.quoteVatValue)} />
                                                    <DetailRow label="Total con IVA" value={currencyFormatter.format(quoteTotalWithVat(wasteRequest) ?? 0)} />
                                                </>
                                            )}
                                            {wasteRequest.quoteObservations && (
                                                <DetailRow label="Observaciones de cotización" value={wasteRequest.quoteObservations} />
                                            )}
                                        </DetailSection>
                                    )}
                                </>
                            ),
                        },
                        ...(showLogistics
                            ? [
                                  {
                                      id: 'logistica',
                                      label: 'Logística',
                                      icon: Truck,
                                      content: (
                                          <>
                                              {wasteRequest.requiresTransport && (
                                                  <DetailSection title="Transporte" icon={Truck}>
                                                      <DetailRow label="Departamento" value={wasteRequest.pickupDepartment ?? '—'} />
                                                      <DetailRow label="Ciudad" value={wasteRequest.pickupCity ?? '—'} />
                                                      <DetailRow label="Dirección" value={wasteRequest.pickupAddress ?? '—'} />
                                                      <DetailRow label="Frecuencia" value={nameById(pickupFrequencies.data, wasteRequest.pickupFrequencyId)} />
                                                      <DetailRow
                                                          label="Inicio de recolección"
                                                          value={
                                                              wasteRequest.pickupStartDate
                                                                  ? formatDateOnly(wasteRequest.pickupStartDate)
                                                                  : '—'
                                                          }
                                                      />
                                                      <DetailRow
                                                          label="Días"
                                                          value={
                                                              wasteRequest.pickupWeekdays.length > 0
                                                                  ? wasteRequest.pickupWeekdays.join(', ')
                                                                  : '—'
                                                          }
                                                      />
                                                  </DetailSection>
                                              )}

                                              {!wasteRequest.requiresTransport &&
                                                  (wasteRequest.deliveryVehicles?.length ?? 0) > 0 && (
                                                      <DetailSection title="Entrega en planta" icon={CalendarClock}>
                                                          <DetailRow
                                                              label="Vehículos"
                                                              value={(wasteRequest.deliveryVehicles ?? [])
                                                                  .map(
                                                                      (vehicle) =>
                                                                          `${vehicle.plate}${vehicle.isPrincipal ? ' (principal)' : ''}`,
                                                                  )
                                                                  .join(', ')}
                                                          />
                                                          {wasteRequest.deliveryProposal?.status === 'PENDIENTE' ? (
                                                              <DetailRow
                                                                  label="Programación"
                                                                  value={`Esperando aprobación (${wasteRequest.deliveryProposal.folio})`}
                                                              />
                                                          ) : (
                                                              <DetailRow
                                                                  label="Primera entrega"
                                                                  value={
                                                                      wasteRequest.deliveryDate
                                                                          ? formatDateOnly(wasteRequest.deliveryDate)
                                                                          : '—'
                                                                  }
                                                              />
                                                          )}
                                                      </DetailSection>
                                                  )}

                                              {!wasteRequest.requiresTransport && (
                                                  <WasteRequestDeliveryProposalsSection
                                                      proposals={wasteRequest.deliveryProposals}
                                                  />
                                              )}

                                              <WasteRequestProgressSection
                                                  wasteRequest={wasteRequest}
                                                  canClose={can('wasteRequest', 'update')}
                                              />

                                              <WasteRequestVehiclesSection
                                                  wasteRequest={wasteRequest}
                                                  canManage={can('wasteRequest', 'update')}
                                              />
                                          </>
                                      ),
                                  },
                              ]
                            : []),
                        {
                            id: 'documentos',
                            label: 'Documentos',
                            icon: FileText,
                            content: (
                                <WasteRequestDocumentsPanel
                                    wasteRequestId={wasteRequest.id}
                                    clientSiesaVerified={wasteRequest.clientSiesaVerified}
                                    canManage={can('wasteRequest', 'manageDocuments')}
                                    onView={setViewingDocument}
                                />
                            ),
                        },
                        {
                            id: 'autorizaciones',
                            label: 'Autorizaciones',
                            icon: ShieldCheck,
                            content: (
                                <DetailSection title="Autorizaciones" icon={ShieldCheck}>
                                    <DetailRow
                                        label="Condición de pago"
                                        value={
                                            wasteRequest.paymentTerms === 'CREDITO'
                                                ? 'Crédito'
                                                : 'Anticipado'
                                        }
                                    />
                                    <ConsentRow
                                        label="Estudio de crédito"
                                        granted={wasteRequest.creditStudyAuthorized}
                                        grantedText="Autorizado por el solicitante"
                                        deniedText="Sin autorización del solicitante"
                                    />
                                    <ConsentRow
                                        label="Tratamiento de datos personales"
                                        granted={wasteRequest.dataProcessingAccepted}
                                        grantedText="Política aceptada"
                                        deniedText="Política no aceptada"
                                    />
                                    {wasteRequest.paymentTerms === 'CREDITO' && (
                                        <>
                                            <div className="mt-1 border-t border-border pt-3">
                                                <DetailRow
                                                    label="Estudio de crédito del cliente"
                                                    value={
                                                        creditClient?.creditStudyStatus
                                                            ? CLIENT_CREDIT_STUDY_STATUS_LABEL[
                                                                  creditClient.creditStudyStatus
                                                              ]
                                                            : 'Sin estudio registrado'
                                                    }
                                                />
                                            </div>
                                            {creditClient?.creditStudyStatus === 'APROBADO' && (
                                                <DetailRow
                                                    label="Cupo aprobado"
                                                    value={
                                                        creditClient.creditLimit != null
                                                            ? currencyFormatter.format(
                                                                  creditClient.creditLimit,
                                                              )
                                                            : '—'
                                                    }
                                                />
                                            )}
                                            {creditClient?.creditStudyStatus === 'RECHAZADO' &&
                                                creditClient.creditStudyReason && (
                                                    <DetailRow
                                                        label="Motivo del rechazo"
                                                        value={creditClient.creditStudyReason}
                                                    />
                                                )}
                                        </>
                                    )}
                                    {wasteRequest.paymentTerms === 'CREDITO' &&
                                        !wasteRequest.creditStudyAuthorized && (
                                            <Alert variant="destructive">
                                                <AlertTriangle />
                                                <AlertDescription>
                                                    La solicitud es a crédito pero el solicitante no
                                                    autorizó el estudio. No consultes centrales de
                                                    riesgo sin esa autorización.
                                                </AlertDescription>
                                            </Alert>
                                        )}
                                </DetailSection>
                            ),
                        },
                        ...(showHistorial
                            ? [
                                  {
                                      id: 'historial',
                                      label: 'Historial',
                                      icon: History,
                                      content: (
                                          <>
                                              {wasteRequest.observations && (
                                                  <DetailSection title="Observaciones" icon={MessageSquare}>
                                                      <p className="text-sm text-foreground">{wasteRequest.observations}</p>
                                                  </DetailSection>
                                              )}

                                              {showCartera && (
                                                  <DetailSection title="Cartera" icon={AlertTriangle}>
                                                      <div className="flex items-center justify-between gap-4 text-sm">
                                                          <span className="text-muted-foreground">Estado de cartera</span>
                                                          {carteraFailed ? (
                                                              <Badge variant="secondary">No se pudo verificar</Badge>
                                                          ) : wasteRequest.carteraHasOverdue ? (
                                                              <Badge variant="destructive">Vencida</Badge>
                                                          ) : (
                                                              <Badge variant="outline">Al día</Badge>
                                                          )}
                                                      </div>
                                                      {carteraFailed && wasteRequest.carteraHasOverdue !== null && (
                                                          <DetailRow
                                                              label="Último dato válido"
                                                              value={wasteRequest.carteraHasOverdue ? 'Vencida' : 'Al día'}
                                                          />
                                                      )}
                                                      <DetailRow
                                                          label="Última verificación"
                                                          value={
                                                              wasteRequest.carteraCheckedAt
                                                                  ? carteraDateTimeFormatter.format(
                                                                        new Date(wasteRequest.carteraCheckedAt),
                                                                    )
                                                                  : 'Sin verificar'
                                                          }
                                                      />
                                                      {wasteRequest.carteraOverdueApproved && (
                                                          <DetailRow label="Aprobada pese a cartera" value="Sí" />
                                                      )}
                                                      {!carteraFailed &&
                                                          wasteRequest.carteraHasOverdue === true &&
                                                          wasteRequest.status !== 'BLOQUEADA' && (
                                                              <Alert variant="destructive">
                                                                  <AlertTriangle />
                                                                  <AlertDescription>
                                                                      El cliente tiene cartera vencida en Siesa. El estado de la
                                                                      solicitud no cambió.
                                                                  </AlertDescription>
                                                              </Alert>
                                                          )}
                                                      {canRefreshCartera && (
                                                          <Button
                                                              size="sm"
                                                              variant="outline"
                                                              className="mt-1 self-start"
                                                              disabled={refreshCartera.isPending}
                                                              onClick={() => refreshCartera.mutate({ silent: false })}
                                                          >
                                                              <RefreshCw
                                                                  className={refreshCartera.isPending ? 'animate-spin' : undefined}
                                                              />
                                                              {refreshCartera.isPending ? 'Verificando…' : 'Verificar ahora'}
                                                          </Button>
                                                      )}
                                                  </DetailSection>
                                              )}

                                              {wasteRequest.statusReason && (
                                                  <DetailSection title="Último cambio de estado" icon={History}>
                                                      <DetailRow label="Motivo" value={wasteRequest.statusReason} />
                                                      <DetailRow
                                                          label="Usuario"
                                                          value={wasteRequest.statusChangedByName ?? '—'}
                                                      />
                                                      <DetailRow
                                                          label="Fecha"
                                                          value={
                                                              wasteRequest.statusChangedAt
                                                                  ? formatDateTime(wasteRequest.statusChangedAt, {
                                                                        dateStyle: 'medium',
                                                                        timeStyle: 'short',
                                                                    })
                                                                  : '—'
                                                          }
                                                      />
                                                  </DetailSection>
                                              )}
                                          </>
                                      ),
                                  },
                              ]
                            : []),
                    ];

                    return (
                        <Tabs value={activeDetailTab} onValueChange={setActiveDetailTab}>
                            <PagedTabsList tabs={detailTabs} value={activeDetailTab} />
                            {detailTabs.map((t) => (
                                <TabsContent key={t.id} value={t.id} className="pt-3">
                                    <motion.div
                                        key={t.id}
                                        variants={fadeUp}
                                        initial="hidden"
                                        animate="visible"
                                        className="flex flex-col gap-4"
                                    >
                                        {t.content}
                                    </motion.div>
                                </TabsContent>
                            ))}
                        </Tabs>
                    );
                })()
            )}
        </>
    );
}

function DetailSection({
    title,
    icon: Icon,
    children,
}: {
    title: string;
    icon?: LucideIcon;
    children: ReactNode;
}) {
    return (
        <section className="flex flex-col gap-3 rounded-lg border border-border bg-muted/30 p-4">
            <div className="flex items-center gap-2">
                {Icon && (
                    <div className="flex size-6 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                        <Icon className="size-3.5" />
                    </div>
                )}
                <h3 className="text-sm font-semibold text-foreground">{title}</h3>
            </div>
            <div className="flex flex-col gap-1.5">{children}</div>
        </section>
    );
}

function ConsentRow({
    label,
    granted,
    grantedText,
    deniedText,
}: {
    label: string;
    granted: boolean;
    grantedText: string;
    deniedText: string;
}) {
    return (
        <div className="flex items-start justify-between gap-4 text-sm">
            <span className="text-muted-foreground">{label}</span>
            <span
                className={
                    granted
                        ? 'flex items-center gap-1.5 text-right font-medium text-emerald-600 dark:text-emerald-400'
                        : 'flex items-center gap-1.5 text-right font-medium text-muted-foreground'
                }
            >
                {granted ? (
                    <CheckCircle2 className="size-3.5 shrink-0" />
                ) : (
                    <XCircle className="size-3.5 shrink-0" />
                )}
                {granted ? grantedText : deniedText}
            </span>
        </div>
    );
}

function DetailRow({ label, value }: { label: string; value: string }) {
    return (
        <div className="flex items-baseline justify-between gap-4 text-sm">
            <span className="text-muted-foreground">{label}</span>
            <span className="text-right font-medium text-foreground">{value}</span>
        </div>
    );
}