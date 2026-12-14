import { useMemo, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import type { ColumnDef } from '@tanstack/react-table';
import {
    ORDER_STAGE_CATEGORY_ORDER,
    orderStageDisplay,
    type OrderStageDisplay,
    type WasteRequest,
    type WasteRequestContractType,
} from '@repo/shared';
import { Eye, FileText, Search } from 'lucide-react';
import { portalShortDate } from '../../../../lib/portal';
import { DataTable } from '../../../../components/data-table';
import { RowActions } from '../../../../components/row-actions';
import { Badge } from '../../../../components/ui/badge';
import { Checkbox } from '../../../../components/ui/checkbox';
import { Input } from '../../../../components/ui/input';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '../../../../components/ui/select';
import { Tooltip, TooltipContent, TooltipTrigger } from '../../../../components/ui/tooltip';
import {
    WasteRequestOverdueBadge,
    WasteRequestStatusBadge,
} from '../../orders/components/waste-request-status-badge';
import { PortalRequestDocumentsDialog } from './PortalRequestDocumentsDialog';
import { usePortalTerms } from '../lib/portal-terms';

type PortalStatusFilter = string;

const CONTRACT_TYPE_LABEL: Record<WasteRequestContractType, string> = {
    PUBLIC: 'Público',
    PRIVATE: 'Privado',
    MIXTO: 'Mixto',
};

function portalDisplay(wasteRequest: WasteRequest): OrderStageDisplay {
    return orderStageDisplay(wasteRequest, { audience: 'client' });
}

function portalDisplayStatus(wasteRequest: WasteRequest): string {
    return portalDisplay(wasteRequest).key;
}

function normalize(value: string) {
    return value
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
}

function searchableText(wasteRequest: WasteRequest): string {
    const items = wasteRequest.items.map((item) => item.wasteType?.name ?? '');
    return normalize(
        [
            wasteRequest.folio,
            wasteRequest.requesterName,
            wasteRequest.requesterDocumentNumber,
            wasteRequest.requesterDocumentType?.name ?? '',
            wasteRequest.requesterRut ?? '',
            portalDisplay(wasteRequest).label,
            wasteRequest.contractType ? CONTRACT_TYPE_LABEL[wasteRequest.contractType] : '',
            ...items,
        ].join(' '),
    );
}

function AuthorizationCheck({
    checked,
    label,
    description,
}: {
    checked: boolean;
    label: string;
    description: string;
}) {
    return (
        <Tooltip>
            <TooltipTrigger asChild>
                <label className="flex cursor-default items-center gap-1.5 text-xs text-muted-foreground">
                    <Checkbox checked={checked} disabled aria-label={description} />
                    <span>{label}</span>
                </label>
            </TooltipTrigger>
            <TooltipContent>{description}</TooltipContent>
        </Tooltip>
    );
}

export function PortalRequestsTable({ requests }: { requests: WasteRequest[] }) {
    const terms = usePortalTerms();
    const navigate = useNavigate();
    const [search, setSearch] = useState('');
    const [filter, setFilter] = useState<PortalStatusFilter>('TODAS');
    const [documentsRequest, setDocumentsRequest] = useState<WasteRequest | null>(null);

    const countByStatus = useMemo(() => {
        const counts = new Map<string, number>();
        for (const wasteRequest of requests) {
            const status = portalDisplayStatus(wasteRequest);
            counts.set(status, (counts.get(status) ?? 0) + 1);
        }
        return counts;
    }, [requests]);

    const filterOptions = useMemo(() => {
        const options = new Map<string, { display: OrderStageDisplay; rank: number }>();
        for (const wasteRequest of requests) {
            const display = portalDisplay(wasteRequest);
            const rank =
                ORDER_STAGE_CATEGORY_ORDER.indexOf(wasteRequest.workflowState.category) * 2 +
                (display.key === wasteRequest.workflowState.code ? 1 : 0);
            if (!options.has(display.key)) options.set(display.key, { display, rank });
        }
        return [...options.values()].sort((a, b) => a.rank - b.rank).map((option) => option.display);
    }, [requests]);

    const visibleRequests = useMemo(() => {
        const term = normalize(search.trim());
        return requests.filter((wasteRequest) => {
            if (filter !== 'TODAS' && portalDisplayStatus(wasteRequest) !== filter) return false;
            if (!term) return true;
            return searchableText(wasteRequest).includes(term);
        });
    }, [requests, filter, search]);

    const columns = useMemo<ColumnDef<WasteRequest>[]>(
        () => [
            {
                id: 'actions',
                header: '',
                enableSorting: false,
                cell: ({ row }) => {
                    const wasteRequest = row.original;
                    return (
                        <RowActions
                            label={`Acciones de la solicitud ${wasteRequest.folio}`}
                            items={[
                                {
                                    label: 'Ver documentos',
                                    icon: FileText,
                                    onSelect: () => setDocumentsRequest(wasteRequest),
                                },
                                {
                                    label: 'Ver detalle',
                                    icon: Eye,
                                    onSelect: () =>
                                        navigate({
                                            to: '/portal/$id',
                                            params: { id: wasteRequest.id },
                                        }),
                                },
                            ]}
                        />
                    );
                },
            },
            {
                id: 'folio',
                header: 'Folio',
                accessorFn: (wasteRequest) => wasteRequest.folio,
                meta: { mobile: 'title' },
                cell: ({ row }) => (
                    <div className="flex flex-col gap-0.5">
                        <span className="font-mono text-[13px] text-foreground">
                            {row.original.folio}
                        </span>
                        <span className="text-xs text-muted-foreground">
                            {portalShortDate.format(new Date(row.original.submittedAt))}
                        </span>
                    </div>
                ),
            },
            {
                id: 'status',
                header: 'Estado',
                accessorFn: (wasteRequest) => portalDisplay(wasteRequest).label,
                meta: { mobileLabel: 'Estado' },
                cell: ({ row }) => (
                    <div className="flex flex-wrap gap-1">
                        <WasteRequestStatusBadge order={row.original} audience="client" />
                        <WasteRequestOverdueBadge overdue={row.original.overdue} requiresTransport={row.original.requiresTransport} />
                    </div>
                ),
            },
            {
                id: 'document',
                header: 'Documento',
                accessorFn: (wasteRequest) =>
                    `${wasteRequest.requesterDocumentType?.name ?? ''} ${
                        wasteRequest.requesterDocumentNumber
                    }`,
                meta: { mobile: 'subtitle' },
                cell: ({ row }) => (
                    <div className="flex flex-col gap-0.5">
                        <span className="text-[13px] text-foreground">
                            {row.original.requesterDocumentType?.name ?? '—'}
                        </span>
                        <span className="font-mono text-xs text-muted-foreground">
                            {row.original.requesterDocumentNumber}
                        </span>
                    </div>
                ),
            },
            {
                id: 'rut',
                header: 'RUT',
                accessorFn: (wasteRequest) => wasteRequest.requesterRut ?? '',
                meta: { mobileLabel: 'RUT' },
                cell: ({ row }) =>
                    row.original.requesterRut ? (
                        <span className="font-mono text-[13px]">{row.original.requesterRut}</span>
                    ) : (
                        <span className="text-muted-foreground">—</span>
                    ),
            },
            {
                id: 'contractType',
                header: 'Tipo de recurso',
                accessorFn: (wasteRequest) =>
                    wasteRequest.contractType
                        ? CONTRACT_TYPE_LABEL[wasteRequest.contractType]
                        : '',
                meta: { mobileLabel: 'Tipo de recurso' },
                cell: ({ row }) =>
                    row.original.contractType ? (
                        <Badge variant="outline">
                            {CONTRACT_TYPE_LABEL[row.original.contractType]}
                        </Badge>
                    ) : (
                        <span className="text-muted-foreground">—</span>
                    ),
            },
            {
                id: 'authorizations',
                header: 'Autorizaciones',
                enableSorting: false,
                meta: { mobileLabel: 'Autorizaciones' },
                cell: ({ row }) => (
                    <div className="flex flex-col gap-1.5">
                        <AuthorizationCheck
                            checked={row.original.dataProcessingAccepted}
                            label="Datos"
                            description={
                                row.original.dataProcessingAccepted
                                    ? 'Tratamiento de datos personales autorizado'
                                    : 'Tratamiento de datos personales no autorizado'
                            }
                        />
                        <AuthorizationCheck
                            checked={row.original.creditStudyAuthorized}
                            label="Crédito"
                            description={
                                row.original.creditStudyAuthorized
                                    ? 'Estudio de crédito autorizado'
                                    : 'Estudio de crédito no autorizado'
                            }
                        />
                    </div>
                ),
            },
        ],
        [navigate],
    );

    return (
        <>
            <DataTable
                columns={columns}
                data={visibleRequests}
                getRowId={(wasteRequest) => wasteRequest.id}
                enableColumnFilters={false}
                pageSizeOptions={[10, 25, 50]}
                defaultPageSize={10}
                emptyMessage="Ninguna solicitud coincide con la búsqueda o el estado seleccionado."
                toolbar={
                    <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-center">
                        <div className="relative w-full sm:max-w-sm">
                            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
                            <Input
                                value={search}
                                onChange={(event) => setSearch(event.target.value)}
                                placeholder={`Buscar por folio, documento, RUT o ${terms.item}`}
                                aria-label="Buscar solicitudes"
                                className="pl-8"
                            />
                        </div>
                        <Select
                            value={filter}
                            onValueChange={(value) => setFilter(value as PortalStatusFilter)}
                        >
                            <SelectTrigger
                                className="w-full sm:w-56"
                                aria-label="Filtrar por estado"
                            >
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="TODAS">Todas · {requests.length}</SelectItem>
                                {filterOptions.map((option) => (
                                    <SelectItem key={option.key} value={option.key}>
                                        {option.label} · {countByStatus.get(option.key) ?? 0}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                }
            />

            <PortalRequestDocumentsDialog
                wasteRequest={documentsRequest}
                onClose={() => setDocumentsRequest(null)}
            />
        </>
    );
}
