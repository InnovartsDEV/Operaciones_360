import { useMemo } from 'react';
import { useNavigate } from '@tanstack/react-router';
import type { ColumnDef } from '@tanstack/react-table';
import {
    CLIENT_WEIGHING_REPORT_STATUS_LABEL,
    PARK_ENTRY_TYPE_LABEL,
    type ClientWeighingReportRow,
    type ClientWeighingReportStatus,
} from '@repo/shared';
import { Scale } from 'lucide-react';
import { formatWeightKg } from '../../lib/weighing';
import { cn } from '../../lib/utils';
import { DataTable } from '../data-table';
import { RowActions } from '../row-actions';
import { Badge } from '../ui/badge';

const dateTimeFormatter = new Intl.DateTimeFormat('es-CO', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'America/Bogota',
});

function formatDateTime(value: string | null): string {
    return value ? dateTimeFormatter.format(new Date(value)) : '—';
}

const STATUS_VARIANT: Record<ClientWeighingReportStatus, 'default' | 'secondary' | 'destructive'> = {
    PENDIENTE: 'secondary',
    COMPLETO: 'default',
    CON_NOVEDAD: 'destructive',
};

function Text({ value, className }: { value: string | null | undefined; className?: string }) {
    return <span className={cn('text-[13px] text-foreground', className)}>{value || '—'}</span>;
}

function Kg({ value }: { value: number | null }) {
    return <span className="block text-right text-[13px] text-foreground tabular-nums">{formatWeightKg(value)}</span>;
}

function Difference({ value }: { value: number | null }) {
    if (value === null) return <Kg value={null} />;
    return (
        <span
            className={cn(
                'block text-right text-[13px] font-medium tabular-nums',
                value < 0 ? 'text-destructive' : value > 0 ? 'text-primary' : 'text-muted-foreground',
            )}
        >
            {value > 0 ? '+' : ''}
            {formatWeightKg(value)}
        </span>
    );
}

export function PortalWeighingReportTable({ rows }: { rows: ClientWeighingReportRow[] }) {
    const navigate = useNavigate();

    const columns = useMemo<ColumnDef<ClientWeighingReportRow>[]>(
        () => [
            {
                id: 'actions',
                header: '',
                enableSorting: false,
                cell: ({ row }) => (
                    <RowActions
                        label={`Acciones del ticket ${row.original.ticketNumber ?? ''}`}
                        items={[
                            {
                                label: 'Ver pesaje',
                                icon: Scale,
                                onSelect: () =>
                                    navigate({ to: '/portal/pesajes/$tripId', params: { tripId: row.original.tripId } }),
                            },
                        ]}
                    />
                ),
            },
            {
                id: 'ticket',
                header: 'N.º de ticket',
                accessorFn: (row) => row.ticketNumber ?? 0,
                meta: { mobile: 'title' },
                cell: ({ row }) => (
                    <span className="font-mono text-[13px] text-foreground">{row.original.ticketNumber ?? '—'}</span>
                ),
            },
            {
                id: 'entryAt',
                header: 'Ingreso',
                accessorFn: (row) => row.entryAt ?? row.serviceDate,
                meta: { mobile: 'subtitle' },
                cell: ({ row }) => <Text value={formatDateTime(row.original.entryAt)} className="whitespace-nowrap" />,
            },
            {
                id: 'exitAt',
                header: 'Salida',
                accessorFn: (row) => row.exitAt ?? '',
                meta: { mobileLabel: 'Salida' },
                cell: ({ row }) => <Text value={formatDateTime(row.original.exitAt)} className="whitespace-nowrap" />,
            },
            {
                id: 'client',
                header: 'Cliente',
                accessorKey: 'clientName',
                meta: { mobileLabel: 'Cliente' },
                cell: ({ row }) => <Text value={row.original.clientName} />,
            },
            {
                id: 'plate',
                header: 'Vehículo / Placa',
                accessorKey: 'plate',
                meta: { mobileLabel: 'Placa' },
                cell: ({ row }) => <Text value={row.original.plate} className="font-mono" />,
            },
            {
                id: 'entryType',
                header: 'Tipo de ingreso',
                accessorFn: (row) => PARK_ENTRY_TYPE_LABEL[row.entryType],
                meta: { mobileLabel: 'Tipo de ingreso' },
                cell: ({ row }) => (
                    <Badge variant={row.original.entryType === 'ENTREGA_CLIENTE' ? 'outline' : 'secondary'}>
                        {PARK_ENTRY_TYPE_LABEL[row.original.entryType]}
                    </Badge>
                ),
            },
            {
                id: 'driver',
                header: 'Conductor',
                accessorFn: (row) => row.driverName ?? '',
                meta: { mobileLabel: 'Conductor' },
                cell: ({ row }) => <Text value={row.original.driverName} />,
            },
            {
                id: 'waste',
                header: 'Producto / Residuo',
                accessorKey: 'wasteTypeName',
                meta: { mobileLabel: 'Residuo' },
                cell: ({ row }) => (
                    <div className="flex w-64 flex-col whitespace-normal">
                        <Text value={row.original.wasteTypeName} className="font-medium" />
                        <span className="text-xs text-muted-foreground">{row.original.generatorName}</span>
                    </div>
                ),
            },
            {
                id: 'treatment',
                header: 'Tratamiento',
                accessorFn: (row) => row.treatmentName ?? '',
                meta: { mobileLabel: 'Tratamiento' },
                cell: ({ row }) => <Text value={row.original.treatmentName} />,
            },
            {
                id: 'requestedKg',
                header: 'Cantidad solicitada',
                accessorFn: (row) => row.requestedKg ?? -1,
                meta: { mobileLabel: 'Solicitado' },
                cell: ({ row }) => <Kg value={row.original.requestedKg} />,
            },
            {
                id: 'fullWeight',
                header: 'Peso lleno',
                accessorFn: (row) => row.fullWeight ?? -1,
                meta: { mobileLabel: 'Peso lleno' },
                cell: ({ row }) => <Kg value={row.original.fullWeight} />,
            },
            {
                id: 'emptyWeight',
                header: 'Peso vacío',
                accessorFn: (row) => row.emptyWeight ?? -1,
                meta: { mobileLabel: 'Peso vacío' },
                cell: ({ row }) => <Kg value={row.original.emptyWeight} />,
            },
            {
                id: 'netWeight',
                header: 'Peso neto recibido',
                accessorFn: (row) => row.netWeight ?? -1,
                meta: { mobileLabel: 'Neto recibido' },
                cell: ({ row }) => <Kg value={row.original.netWeight} />,
            },
            {
                id: 'difference',
                header: 'Diferencia',
                accessorFn: (row) => row.differenceKg ?? 0,
                meta: { mobileLabel: 'Diferencia' },
                cell: ({ row }) => <Difference value={row.original.differenceKg} />,
            },
            {
                id: 'observations',
                header: 'Observaciones',
                accessorFn: (row) => row.observations ?? '',
                meta: { mobileLabel: 'Observaciones' },
                cell: ({ row }) => (
                    <span
                        className="line-clamp-2 block w-56 text-[13px] whitespace-normal text-muted-foreground"
                        title={row.original.observations ?? undefined}
                    >
                        {row.original.observations ?? '—'}
                    </span>
                ),
            },
            {
                id: 'status',
                header: 'Estado',
                accessorFn: (row) => CLIENT_WEIGHING_REPORT_STATUS_LABEL[row.status],
                meta: { mobileLabel: 'Estado' },
                cell: ({ row }) => (
                    <Badge variant={STATUS_VARIANT[row.original.status]}>
                        {CLIENT_WEIGHING_REPORT_STATUS_LABEL[row.original.status]}
                    </Badge>
                ),
            },
        ],
        [navigate],
    );

    return (
        <DataTable
            columns={columns}
            data={rows}
            getRowId={(row) => row.id}
            enableColumnFilters={false}
            scrollX
            emptyMessage="No hay pesajes que coincidan con los filtros."
        />
    );
}
