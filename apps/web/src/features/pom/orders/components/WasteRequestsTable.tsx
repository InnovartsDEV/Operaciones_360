import { formatDate } from '@/lib/date-time';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import type { ColumnDef, RowSelectionState, VisibilityState } from '@tanstack/react-table';
import { scheduledVehicleCount, isOrderInProgress, type WasteRequest } from '@repo/shared';
import { useOrderWorkflowStages } from '../api/workflow';
import { usePermissionString } from './OrderNextStepPanel';
import { CheckCircle2, Columns3, CalendarCheck, Eye, Pencil, UserRound, ListChecks, X } from 'lucide-react';
import { usePermissions } from '../../../../lib/permissions';
import { useBusinessTerms } from '../../../../lib/business-terms';
import { DataTable } from '../../../../components/data-table';
import { TruncatedText } from '../../../../components/truncated-text';
import { WasteRequestProgressInline } from '../components/WasteRequestProgressSection';
import { Button } from '../../../../components/ui/button';
import { Badge } from '../../../../components/ui/badge';
import { formatDateOnly } from '../../../../lib/date-only';
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '../../../../components/ui/dropdown-menu';
import { WasteRequestOverdueBadge, WasteRequestStatusBadge } from '../components/waste-request-status-badge';
import { RowActions } from '../../../../components/row-actions';
import { LIST_COLUMN_VISIBILITY_STORAGE_KEY, currencyFormatter, loadListColumnVisibility } from '../lib/orders-list';

export function WasteRequestsTable({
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
    const { data: workflowStages } = useOrderWorkflowStages();
    const hasPermission = usePermissionString();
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

    const canChangeStatus = (wr: WasteRequest) => {
        if (!can('wasteRequest', 'update')) return false;
        const stage = workflowStages?.states.find((state) => state.code === wr.workflowState.code);
        if (!stage) return true;
        return stage.manualExits.some((exit) => hasPermission(exit.permission));
    };

    const canConfirmScheduling = (wr: WasteRequest) =>
        isOrderInProgress(wr) &&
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
                        <WasteRequestStatusBadge order={row.original} />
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
        workflowStages,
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
                {selectionMode ? (
                    <div className="flex w-full flex-wrap items-center gap-3 rounded-lg border border-primary/20 bg-primary/5 px-3 py-2">
                        <div className="flex min-w-0 items-center gap-2">
                            <ListChecks className="size-4 shrink-0 text-primary" aria-hidden="true" />
                            <span className="text-sm font-medium text-foreground">
                                {selectedIds.length === 0
                                    ? 'Selecciona una o más solicitudes'
                                    : selectedIds.length === 1
                                      ? '1 solicitud seleccionada'
                                      : `${selectedIds.length} solicitudes seleccionadas`}
                            </span>
                        </div>
                        <div className="ml-auto flex flex-wrap items-center gap-2">
                            <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => {
                                    setSelectionMode(false);
                                    setRowSelection({});
                                }}
                            >
                                <X />
                                Cancelar
                            </Button>
                            <Button
                                type="button"
                                size="sm"
                                disabled={selectedIds.length === 0}
                                onClick={() => onBulkAssign(selectedIds)}
                            >
                                <UserRound />
                                Asignar responsable
                            </Button>
                        </div>
                    </div>
                ) : (
                    <>
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button type="button" variant="outline" size="sm">
                                    <Columns3 />
                                    Columnas
                                    {hiddenCount > 0 && (
                                        <Badge variant="secondary" className="ml-1 font-normal">
                                            {hiddenCount} ocultas
                                        </Badge>
                                    )}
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
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                    setSelectionMode(true);
                                    setRowSelection({});
                                }}
                            >
                                <ListChecks />
                                Seleccionar solicitudes
                            </Button>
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

export function WasteRequestFlags({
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
