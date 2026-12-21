import { useMemo } from 'react';
import { useNavigate } from '@tanstack/react-router';
import type { ColumnDef } from '@tanstack/react-table';
import {
    CLIENT_WEIGHING_REPORT_STATUS_LABEL,
    PARK_ENTRY_TYPE_LABEL,
    type ClientWeighingReportRow,
    type ClientWeighingReportStatus,
} from '@repo/shared';
import { Info, Scale } from 'lucide-react';
import { formatWeightKg } from '../../../../lib/weighing';
import { usePortalTicketNumberFormatter } from '../../../../lib/ticket-number';
import { cn } from '../../../../lib/utils';
import { DataTable } from '../../../../components/data-table';
import { RowActions } from '../../../../components/row-actions';
import { Badge } from '../../../../components/ui/badge';
import { Tooltip, TooltipContent, TooltipTrigger } from '../../../../components/ui/tooltip';
import { usePortalTerms } from '../lib/portal-terms';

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

function HintHeader({ label, hint }: { label: string; hint: string }) {
    return (
        <span className="inline-flex items-center gap-1">
            {label}
            <Tooltip>
                <TooltipTrigger asChild>
                    <span
                        tabIndex={0}
                        aria-label={hint}
                        onClick={(event) => event.stopPropagation()}
                        className="inline-flex size-4 cursor-help items-center justify-center rounded-full text-muted-foreground hover:text-foreground"
                    >
                        <Info className="size-3.5" />
                    </span>
                </TooltipTrigger>
                <TooltipContent className="max-w-64 text-left font-normal">{hint}</TooltipContent>
            </Tooltip>
        </span>
    );
}

function CalcBadge({ children, hint }: { children: string; hint?: string }) {
    return (
        <Badge
            variant="outline"
            title={hint}
            className="ml-auto h-4 px-1.5 text-[10px] font-normal text-muted-foreground"
        >
            {children}
        </Badge>
    );
}

function KgWithBadge({ value, badge, hint }: { value: number | null; badge: string | null; hint?: string }) {
    return (
        <div className="flex flex-col items-end gap-0.5">
            <Kg value={value} />
            {badge && <CalcBadge hint={hint}>{badge}</CalcBadge>}
        </div>
    );
}

function emptyWeightBadge(row: ClientWeighingReportRow): string | null {
    if (row.emptyWeight === null) return null;
    return row.netWeightMethod === 'ENTRADA_TARA' ? 'Tara registrada' : 'Pesado a la salida';
}

function netWeightBadge(row: ClientWeighingReportRow, items: string): { label: string; hint: string } | null {
    if (row.netWeight === null) return null;
    if (row.sharedTrip) {
        return {
            label: 'Tu parte del viaje',
            hint: `El vehículo trajo ${items} de varios clientes: el neto del tiquete se reparte en proporción a lo declarado por cada uno.`,
        };
    }
    return row.netWeightMethod === 'ENTRADA_TARA'
        ? { label: 'Lleno − tara', hint: 'Peso lleno menos la tara registrada del vehículo.' }
        : { label: 'Lleno − salida', hint: 'Peso lleno menos el peso del vehículo vacío al salir.' };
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

export function PortalWeighingReportTable({
    rows,
    organizationId,
}: {
    rows: ClientWeighingReportRow[];
    organizationId?: string;
}) {
    const terms = usePortalTerms();
    const navigate = useNavigate();
    const formatTicket = usePortalTicketNumberFormatter(organizationId);

    const columns = useMemo<ColumnDef<ClientWeighingReportRow>[]>(
        () => [
            {
                id: 'actions',
                header: '',
                enableSorting: false,
                cell: ({ row }) => (
                    <RowActions
                        label={`Acciones del ticket ${row.original.ticketNumber !== null ? formatTicket(row.original.ticketNumber) : ''}`}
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
                    <span className="font-mono text-[13px] text-foreground">{row.original.ticketNumber !== null ? formatTicket(row.original.ticketNumber) : '—'}</span>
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
                header: terms.reportItemHeader,
                accessorKey: 'wasteTypeName',
                meta: { mobileLabel: terms.itemTitle },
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
                header: () => (
                    <HintHeader
                        label="Cantidad solicitada"
                        hint={`Kilos declarados para este ticket: lo informado por el conductor o, si no hay, lo que pediste en la solicitud. Si el ticket trae varios ${terms.items}, es la suma.`}
                    />
                ),
                accessorFn: (row) => row.requestedKg ?? -1,
                meta: { mobileLabel: 'Solicitado' },
                cell: ({ row }) => <Kg value={row.original.requestedKg} />,
            },
            {
                id: 'fullWeight',
                header: () => (
                    <HintHeader label="Peso lleno" hint="Peso del vehículo cargado al ingresar al parque (báscula de entrada)." />
                ),
                accessorFn: (row) => row.fullWeight ?? -1,
                meta: { mobileLabel: 'Peso lleno' },
                cell: ({ row }) => <Kg value={row.original.fullWeight} />,
            },
            {
                id: 'emptyWeight',
                header: () => (
                    <HintHeader
                        label="Peso vacío"
                        hint="Peso del vehículo sin carga: se pesa al salir tras descargar o, si el vehículo ya tiene tara registrada, se usa esa tara."
                    />
                ),
                accessorFn: (row) => row.emptyWeight ?? -1,
                meta: { mobileLabel: 'Peso vacío' },
                cell: ({ row }) => (
                    <KgWithBadge value={row.original.emptyWeight} badge={emptyWeightBadge(row.original)} />
                ),
            },
            {
                id: 'netWeight',
                header: () => (
                    <HintHeader
                        label="Peso neto recibido"
                        hint={`Peso lleno menos peso vacío: lo que realmente descargaste. Coincide con el neto del tiquete, salvo cuando el vehículo trajo ${terms.items} de otros clientes (ahí ves solo tu parte).`}
                    />
                ),
                accessorFn: (row) => row.netWeight ?? -1,
                meta: { mobileLabel: 'Neto recibido' },
                cell: ({ row }) => {
                    const badge = netWeightBadge(row.original, terms.items);
                    return <KgWithBadge value={row.original.netWeight} badge={badge?.label ?? null} hint={badge?.hint} />;
                },
            },
            {
                id: 'difference',
                header: () => (
                    <HintHeader
                        label="Diferencia"
                        hint="Peso neto recibido menos cantidad solicitada. Positiva: llegó más de lo declarado; negativa: llegó menos."
                    />
                ),
                accessorFn: (row) => row.differenceKg ?? 0,
                meta: { mobileLabel: 'Diferencia' },
                cell: ({ row }) => (
                    <div className="flex flex-col items-end gap-0.5">
                        <Difference value={row.original.differenceKg} />
                        {row.original.differenceKg !== null && <CalcBadge>Neto − solicitado</CalcBadge>}
                    </div>
                ),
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
                header: () => (
                    <HintHeader
                        label="Estado"
                        hint="Pendiente: el vehículo aún no termina el pesaje. Completo: pesaje cerrado sin observaciones. Con novedad: falta el neto, hay observaciones o la fecha quedó en revisión."
                    />
                ),
                accessorFn: (row) => CLIENT_WEIGHING_REPORT_STATUS_LABEL[row.status],
                meta: { mobileLabel: 'Estado' },
                cell: ({ row }) => (
                    <Badge variant={STATUS_VARIANT[row.original.status]}>
                        {CLIENT_WEIGHING_REPORT_STATUS_LABEL[row.original.status]}
                    </Badge>
                ),
            },
        ],
        [navigate, terms, formatTicket],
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
