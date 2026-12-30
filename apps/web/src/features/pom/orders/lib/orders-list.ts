import type { VisibilityState } from '@tanstack/react-table';
import { orderDisplayStages, type OrderStageDisplay, type OrderWorkflowStages, type WasteRequest } from '@repo/shared';

export type WasteRequestsSearch = {
    solicitud?: string;
    cotizar?: boolean;
};

export function statusColumns(stages: OrderWorkflowStages | undefined): OrderStageDisplay[] {
    return stages ? orderDisplayStages(stages.states) : [];
}

const DEFAULT_HIDDEN_STATUSES = ['BLOQUEADA', 'CERRADA', 'RECHAZADA'];

export const HIDDEN_COLUMNS_STORAGE_KEY = 'waste-requests-kanban-hidden-columns';

export function loadHiddenColumns(): Set<string> {
    try {
        const raw = localStorage.getItem(HIDDEN_COLUMNS_STORAGE_KEY);
        if (!raw) return new Set(DEFAULT_HIDDEN_STATUSES);
        const parsed = JSON.parse(raw) as unknown;
        return new Set(Array.isArray(parsed) ? parsed.filter((s): s is string => typeof s === 'string') : []);
    } catch {
        return new Set(DEFAULT_HIDDEN_STATUSES);
    }
}

export const LIST_COLUMN_VISIBILITY_STORAGE_KEY = 'waste-requests-list-column-visibility';

export function loadListColumnVisibility(): VisibilityState {
    try {
        const raw = localStorage.getItem(LIST_COLUMN_VISIBILITY_STORAGE_KEY);
        return raw ? (JSON.parse(raw) as VisibilityState) : {};
    } catch {
        return {};
    }
}

const BOARD_LIMIT = 500;

export const STATUS_FILTER_ALL = '__ALL__';

export type StatusFilterValue = string;

export function statusFilterOptions(columns: OrderStageDisplay[]): { label: string; value: StatusFilterValue }[] {
    return [
        { label: 'Todos los estados', value: STATUS_FILTER_ALL },
        ...columns.map((column) => ({ label: column.label, value: column.key })),
    ];
}

export const FILTER_ALL = '__ALL__';

export const carteraDateTimeFormatter = new Intl.DateTimeFormat('es-CO', {
    timeZone: 'America/Bogota',
    dateStyle: 'medium',
    timeStyle: 'short',
});

export type ClientStatusFilterValue = 'NEW' | 'EXISTING' | typeof FILTER_ALL;

export const CLIENT_STATUS_FILTER_OPTIONS: { label: string; value: ClientStatusFilterValue }[] = [
    { label: 'Todos los clientes', value: FILTER_ALL },
    { label: 'Cliente nuevo', value: 'NEW' },
    { label: 'Cliente existente', value: 'EXISTING' },
];

export type RequiresTransportFilterValue = 'YES' | 'NO' | typeof FILTER_ALL;

export const REQUIRES_TRANSPORT_FILTER_OPTIONS: { label: string; value: RequiresTransportFilterValue }[] = [
    { label: 'Todas', value: FILTER_ALL },
    { label: 'Sí', value: 'YES' },
    { label: 'No', value: 'NO' },
];

export type WasteRequestsResponse = { items: WasteRequest[]; total: number };

export const currencyFormatter = new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
});

export type WasteRequestFilters = {
    search: string;
    statusFilter: StatusFilterValue;
    treatmentFilter: string;
    wasteTypeFilter: string;
    clientStatusFilter: ClientStatusFilterValue;
    assignedMemberFilter: string;
    requiresTransportFilter: RequiresTransportFilterValue;
    overdueOnly: boolean;
    readyToCloseOnly: boolean;
};

function appendWasteRequestFilters(params: URLSearchParams, filters: WasteRequestFilters) {
    if (filters.requiresTransportFilter !== FILTER_ALL)
        params.set(
            'requiresTransport',
            filters.requiresTransportFilter === 'YES' ? 'true' : 'false',
        );
    if (filters.search) params.set('search', filters.search);
    if (filters.statusFilter !== STATUS_FILTER_ALL) params.set('status', filters.statusFilter);
    if (filters.treatmentFilter !== FILTER_ALL)
        params.set('treatmentId', filters.treatmentFilter);
    if (filters.wasteTypeFilter !== FILTER_ALL)
        params.set('wasteTypeId', filters.wasteTypeFilter);
    if (filters.clientStatusFilter !== FILTER_ALL)
        params.set('clientStatus', filters.clientStatusFilter);
    if (filters.assignedMemberFilter !== FILTER_ALL)
        params.set('assignedMemberId', filters.assignedMemberFilter);
    if (filters.overdueOnly) params.set('overdue', 'true');
    if (filters.readyToCloseOnly) params.set('readyToClose', 'true');
}

export function buildListPath(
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
    appendWasteRequestFilters(params, {
        search,
        statusFilter,
        treatmentFilter,
        wasteTypeFilter,
        clientStatusFilter,
        assignedMemberFilter,
        requiresTransportFilter,
        overdueOnly,
        readyToCloseOnly,
    });
    const qs = params.toString();
    return `/api/orders${qs ? `?${qs}` : ''}`;
}

export function buildBoardPath(search: string) {
    const qs = search ? `?search=${encodeURIComponent(search)}` : '';
    return `/api/orders?limit=${BOARD_LIMIT}${qs ? `&${qs.slice(1)}` : ''}`;
}

export function buildExportPath(filters: WasteRequestFilters) {
    const params = new URLSearchParams();
    appendWasteRequestFilters(params, filters);
    const qs = params.toString();
    return `${import.meta.env.VITE_API_URL}/api/orders/export${qs ? `?${qs}` : ''}`;
}
