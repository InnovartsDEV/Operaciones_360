import type { VisibilityState } from '@tanstack/react-table';
import { WASTE_REQUEST_DISPLAY_STATUSES, WASTE_REQUEST_DISPLAY_STATUS_LABEL, type WasteRequestDisplayStatus, type WasteRequest } from '@repo/shared';

export type WasteRequestsSearch = {
    solicitud?: string;
    cotizar?: boolean;
};

export const STATUS_COLUMNS: WasteRequestDisplayStatus[] = WASTE_REQUEST_DISPLAY_STATUSES;

const DEFAULT_HIDDEN_STATUSES: WasteRequestDisplayStatus[] = ['BLOQUEADA', 'CERRADA', 'RECHAZADA'];

export const HIDDEN_COLUMNS_STORAGE_KEY = 'waste-requests-kanban-hidden-columns';

export function loadHiddenColumns(): Set<WasteRequestDisplayStatus> {
    try {
        const raw = localStorage.getItem(HIDDEN_COLUMNS_STORAGE_KEY);
        if (!raw) return new Set(DEFAULT_HIDDEN_STATUSES);
        const parsed = JSON.parse(raw) as WasteRequestDisplayStatus[];
        return new Set(parsed.filter((s) => STATUS_COLUMNS.includes(s)));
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

export type StatusFilterValue = WasteRequestDisplayStatus | typeof STATUS_FILTER_ALL;

export const STATUS_FILTER_OPTIONS: { label: string; value: StatusFilterValue }[] = [
    { label: 'Todos los estados', value: STATUS_FILTER_ALL },
    ...STATUS_COLUMNS.map((status) => ({
        label: WASTE_REQUEST_DISPLAY_STATUS_LABEL[status],
        value: status as StatusFilterValue,
    })),
];

export const FILTER_ALL = '__ALL__';

export const CARTERA_FROZEN_STATUSES: WasteRequest['status'][] = ['CERRADA', 'RECHAZADA'];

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
    return `/api/orders${qs ? `?${qs}` : ''}`;
}

export function buildBoardPath(search: string) {
    const qs = search ? `?search=${encodeURIComponent(search)}` : '';
    return `/api/orders?limit=${BOARD_LIMIT}${qs ? `&${qs.slice(1)}` : ''}`;
}

export function buildExportPath(search: string, statusFilter: StatusFilterValue) {
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    if (statusFilter !== STATUS_FILTER_ALL) params.set('status', statusFilter);
    const qs = params.toString();
    return `${import.meta.env.VITE_API_URL}/api/orders/export${qs ? `?${qs}` : ''}`;
}
