import { useMemo, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import type { ColumnDef } from '@tanstack/react-table';
import { CLIENT_DELIVERY_PENDING_LABEL, type ClientPortalService, type ScheduledServiceStatus } from '@repo/shared';
import { Eye, FileText, Search } from 'lucide-react';
import {
    formatServiceDate,
    formatServiceWaste,
    isServiceOverdue,
    SERVICE_STATUS_LABEL,
} from '../../lib/portal-services';
import { DataTable } from '../data-table';
import { RowActions } from '../row-actions';
import { Badge } from '../ui/badge';
import { Input } from '../ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';
import { WasteRequestOverdueBadge } from '../waste-request-status-badge';

type ServiceFilter = 'TODOS' | 'ACTIVOS' | 'ATRASADOS' | ScheduledServiceStatus;

const STATUS_FILTERS: ScheduledServiceStatus[] = [
    'PROGRAMADO',
    'CONFIRMADO',
    'EN_RUTA',
    'RECOLECTANDO',
    'PENDIENTE_INGRESO',
    'EJECUTADO',
];

const ACTIVE_STATUSES: ScheduledServiceStatus[] = [
    'PROGRAMADO',
    'CONFIRMADO',
    'EN_RUTA',
    'RECOLECTANDO',
    'PENDIENTE_INGRESO',
];

function normalize(value: string) {
    return value
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .toLowerCase();
}

function searchableText(service: ClientPortalService): string {
    return normalize(
        [
            service.serviceNumber ?? '',
            service.wasteRequest?.folio ?? '',
            service.referenceRequest?.folio ?? '',
            service.fixedRouteName ?? '',
            SERVICE_STATUS_LABEL[service.status],
            ...service.wastes.map((waste) => waste.wasteTypeName ?? ''),
        ].join(' '),
    );
}

function matchesFilter(service: ClientPortalService, filter: ServiceFilter): boolean {
    if (filter === 'TODOS') return true;
    if (filter === 'ACTIVOS') return ACTIVE_STATUSES.includes(service.status);
    if (filter === 'ATRASADOS') return isServiceOverdue(service);
    return service.status === filter;
}

export function PortalServicesTable({ services }: { services: ClientPortalService[] }) {
    const navigate = useNavigate();
    const [search, setSearch] = useState('');
    const [filter, setFilter] = useState<ServiceFilter>('ACTIVOS');

    const counts = useMemo(() => {
        const byFilter = new Map<ServiceFilter, number>();
        for (const service of services) {
            for (const option of ['ACTIVOS', 'ATRASADOS', ...STATUS_FILTERS] as ServiceFilter[]) {
                if (matchesFilter(service, option)) byFilter.set(option, (byFilter.get(option) ?? 0) + 1);
            }
        }
        return byFilter;
    }, [services]);

    const visibleServices = useMemo(() => {
        const term = normalize(search.trim());
        return services.filter((service) => {
            if (!matchesFilter(service, filter)) return false;
            if (!term) return true;
            return searchableText(service).includes(term);
        });
    }, [services, filter, search]);

    const columns = useMemo<ColumnDef<ClientPortalService>[]>(
        () => [
            {
                id: 'actions',
                header: '',
                enableSorting: false,
                cell: ({ row }) => {
                    const service = row.original;
                    return (
                        <RowActions
                            label={`Acciones del servicio ${service.serviceNumber ?? ''}`}
                            items={[
                                {
                                    label: 'Ver detalle',
                                    icon: Eye,
                                    onSelect: () =>
                                        navigate({
                                            to: '/portal/servicios/$serviceId',
                                            params: { serviceId: service.id },
                                        }),
                                },
                                ...(service.wasteRequest
                                    ? [
                                          {
                                              label: `Ver solicitud ${service.wasteRequest.folio}`,
                                              icon: FileText,
                                              onSelect: () =>
                                                  navigate({
                                                      to: '/portal/$id',
                                                      params: { id: service.wasteRequest!.id },
                                                  }),
                                          },
                                      ]
                                    : []),
                            ]}
                        />
                    );
                },
            },
            {
                id: 'service',
                header: 'Servicio',
                accessorFn: (service) => service.serviceNumber ?? '',
                meta: { mobile: 'title' },
                cell: ({ row }) => (
                    <span className="font-mono text-[13px] text-foreground">
                        {row.original.serviceNumber ?? '—'}
                    </span>
                ),
            },
            {
                id: 'status',
                header: 'Estado',
                accessorFn: (service) => SERVICE_STATUS_LABEL[service.status],
                meta: { mobileLabel: 'Estado' },
                cell: ({ row }) => (
                    <div className="flex flex-wrap gap-1">
                        <Badge variant={row.original.status === 'EJECUTADO' ? 'default' : 'secondary'}>
                            {SERVICE_STATUS_LABEL[row.original.status]}
                        </Badge>
                        <WasteRequestOverdueBadge overdue={isServiceOverdue(row.original)} label={row.original.isClientDelivery ? CLIENT_DELIVERY_PENDING_LABEL : 'Atrasado'} />
                    </div>
                ),
            },
            {
                id: 'date',
                header: 'Fecha programada',
                accessorFn: (service) => `${service.serviceDate} ${service.pickupTime ?? ''}`,
                meta: { mobile: 'subtitle' },
                cell: ({ row }) => <span className="text-[13px] text-foreground">{formatServiceDate(row.original)}</span>,
            },
            {
                id: 'origin',
                header: 'Origen',
                accessorFn: (service) =>
                    service.wasteRequest?.folio ?? service.referenceRequest?.folio ?? service.fixedRouteName ?? 'Ruta fija',
                meta: { mobileLabel: 'Origen' },
                cell: ({ row }) =>
                    row.original.wasteRequest ? (
                        <div className="flex flex-col gap-0.5">
                            <span className="text-[13px] text-foreground">Solicitud</span>
                            <span className="font-mono text-xs text-muted-foreground">
                                {row.original.wasteRequest.folio}
                            </span>
                        </div>
                    ) : row.original.referenceRequest ? (
                        <div className="flex flex-col gap-0.5">
                            <span className="text-[13px] text-foreground">
                                {row.original.fixedRouteName ? 'Entrega recurrente' : 'Entrega adicional'}
                            </span>
                            <span className="font-mono text-xs text-muted-foreground">
                                {row.original.referenceRequest.folio}
                            </span>
                        </div>
                    ) : (
                        <div className="flex flex-col gap-0.5">
                            <span className="text-[13px] text-foreground">Ruta fija</span>
                            <span className="text-xs text-muted-foreground">{row.original.fixedRouteName ?? '—'}</span>
                        </div>
                    ),
            },
            {
                id: 'wastes',
                header: 'Residuos',
                enableSorting: false,
                meta: { mobileLabel: 'Residuos' },
                cell: ({ row }) =>
                    row.original.wastes.length > 0 ? (
                        <ul className="flex flex-col gap-0.5 text-[13px] text-foreground">
                            {row.original.wastes.map((waste, index) => (
                                <li key={`${waste.wasteTypeName ?? 'residuo'}-${index}`} className="max-w-md truncate">
                                    {formatServiceWaste(waste)}
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <span className="text-muted-foreground">—</span>
                    ),
            },
        ],
        [navigate],
    );

    return (
        <DataTable
            columns={columns}
            data={visibleServices}
            getRowId={(service) => service.id}
            enableColumnFilters={false}
            pageSizeOptions={[10, 25, 50]}
            defaultPageSize={10}
            emptyMessage="Ningún servicio coincide con la búsqueda o el estado seleccionado."
            toolbar={
                <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-center">
                    <div className="relative w-full sm:max-w-sm">
                        <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
                        <Input
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                            placeholder="Buscar por servicio, solicitud, ruta o residuo"
                            aria-label="Buscar servicios"
                            className="pl-8"
                        />
                    </div>
                    <Select value={filter} onValueChange={(value) => setFilter(value as ServiceFilter)}>
                        <SelectTrigger className="w-full sm:w-56" aria-label="Filtrar por estado">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="TODOS">Todos · {services.length}</SelectItem>
                            <SelectItem value="ACTIVOS">Activos · {counts.get('ACTIVOS') ?? 0}</SelectItem>
                            <SelectItem value="ATRASADOS">Atrasados · {counts.get('ATRASADOS') ?? 0}</SelectItem>
                            {STATUS_FILTERS.map((status) => (
                                <SelectItem key={status} value={status}>
                                    {SERVICE_STATUS_LABEL[status]} · {counts.get(status) ?? 0}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
            }
        />
    );
}
