import * as React from 'react';
import {
    type Cell,
    type Column,
    type ColumnDef,
    type ColumnFiltersState,
    type OnChangeFn,
    type Row,
    type RowSelectionState,
    flexRender,
    getCoreRowModel,
    getFilteredRowModel,
    getPaginationRowModel,
    getSortedRowModel,
    type SortingState,
    type Table as TanstackTable,
    type VisibilityState,
    useReactTable,
} from '@tanstack/react-table';
import {
    ArrowDown,
    ArrowUp,
    ArrowUpDown,
    ChevronDown,
    ChevronLeft,
    ChevronRight,
    SlidersHorizontal,
} from 'lucide-react';
import { motion } from 'motion/react';
import { cn } from '@/lib/utils';
import { pageItems } from '@/lib/pagination';
import { useIsMobile } from '@/hooks/use-mobile';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import {
    Card,
    CardAction,
    CardContent,
    CardDescription,
    CardFooter,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Table, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { MotionTableBody, MotionTableRow } from '@/components/motion-table';
import { rowFade, rowStagger } from '@/lib/motion';
import { DEFAULT_PAGE_SIZE, PAGE_SIZE_OPTIONS } from '@/lib/page-size';

export type DataTableFilterOption = { label: string; value: string };

export type DataTableMeta = {
    filterPlaceholder?: string;
    filterType?: 'text' | 'select';
    filterOptions?: DataTableFilterOption[];
    mobile?: 'title' | 'subtitle' | 'hidden';
    mobileLabel?: string;
};

const CLEAR_FILTER_VALUE = '__all__';

type DataTableProps<TData, TV> = {
    columns: ColumnDef<TData, TV>[];
    data: TData[];
    pageSizeOptions?: readonly number[];
    defaultPageSize?: number;
    enableColumnFilters?: boolean;
    toolbar?: React.ReactNode;
    emptyMessage?: string;
    className?: string;
    enableRowSelection?: boolean;
    rowSelection?: RowSelectionState;
    onRowSelectionChange?: OnChangeFn<RowSelectionState>;
    getRowId?: (row: TData) => string;
    columnVisibility?: VisibilityState;
    onColumnVisibilityChange?: OnChangeFn<VisibilityState>;
    renderMobileCard?: (row: Row<TData>) => React.ReactNode;
    scrollX?: boolean;
    /** Paginación en servidor: la tabla deja de trocear `data` y avisa de los cambios de página. */
    manualPagination?: boolean;
    /** Total de filas en servidor. Obligatorio con manualPagination. */
    rowCount?: number;
    pagination?: { pageIndex: number; pageSize: number };
    onPaginationChange?: OnChangeFn<{ pageIndex: number; pageSize: number }>;
};

function columnMeta<TData>(column: Column<TData, unknown>): DataTableMeta | undefined {
    return column.columnDef.meta as DataTableMeta | undefined;
}

function isFilterableColumn<TData>(column: Column<TData, unknown>, enabled: boolean) {
    return enabled && column.getCanFilter() && column.id !== 'actions' && column.id !== 'select';
}

function ColumnFilter<TData>({
    column,
    className,
}: {
    column: Column<TData, unknown>;
    className?: string;
}) {
    const meta = columnMeta(column);
    if (meta?.filterType === 'select') {
        return (
            <Select
                value={(column.getFilterValue() as string | undefined) ?? CLEAR_FILTER_VALUE}
                onValueChange={(value) =>
                    column.setFilterValue(value === CLEAR_FILTER_VALUE ? undefined : value)
                }
            >
                <SelectTrigger
                    className={cn('w-full text-xs', className)}
                    aria-label={`Filtrar por ${column.id}`}
                >
                    <SelectValue placeholder={meta.filterPlaceholder ?? 'Todos'} />
                </SelectTrigger>
                <SelectContent>
                    <SelectItem value={CLEAR_FILTER_VALUE}>Todos</SelectItem>
                    {meta.filterOptions?.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                            {option.label}
                        </SelectItem>
                    ))}
                </SelectContent>
            </Select>
        );
    }
    return (
        <Input
            value={(column.getFilterValue() as string) ?? ''}
            onChange={(event) => column.setFilterValue(event.target.value || undefined)}
            placeholder={meta?.filterPlaceholder ?? 'Filtrar…'}
            className={cn('text-xs', className)}
            aria-label={`Filtrar por ${column.id}`}
        />
    );
}

function headerLabel<TData>(table: TanstackTable<TData>, column: Column<TData, unknown>) {
    const meta = columnMeta(column);
    if (meta?.mobileLabel) return meta.mobileLabel;
    const header = column.columnDef.header;
    if (typeof header === 'string') return header;
    const flatHeader = table.getFlatHeaders().find((h) => h.column.id === column.id);
    return flatHeader ? flexRender(header, flatHeader.getContext()) : column.id;
}

function DefaultMobileCard<TData>({
    row,
    table,
}: {
    row: Row<TData>;
    table: TanstackTable<TData>;
}) {
    const cells = row.getVisibleCells();
    const byRole = (role: DataTableMeta['mobile']) =>
        cells.find((cell) => columnMeta(cell.column)?.mobile === role);
    const selectCell = cells.find((cell) => cell.column.id === 'select');
    const actionsCell = cells.find((cell) => cell.column.id === 'actions');
    const titleCell =
        byRole('title') ??
        cells.find((cell) => cell.column.id !== 'select' && cell.column.id !== 'actions');
    const subtitleCell = byRole('subtitle');
    const fieldCells = cells.filter(
        (cell: Cell<TData, unknown>) =>
            cell !== selectCell &&
            cell !== actionsCell &&
            cell !== titleCell &&
            cell !== subtitleCell &&
            columnMeta(cell.column)?.mobile !== 'hidden',
    );

    return (
        <Card size="sm" className={cn(row.getIsSelected() && 'ring-primary')}>
            <CardHeader>
                {titleCell && (
                    <CardTitle className="min-w-0 break-words">
                        {flexRender(titleCell.column.columnDef.cell, titleCell.getContext())}
                    </CardTitle>
                )}
                {subtitleCell && (
                    <CardDescription className="min-w-0 break-words">
                        {flexRender(subtitleCell.column.columnDef.cell, subtitleCell.getContext())}
                    </CardDescription>
                )}
                {selectCell && (
                    <CardAction>
                        {flexRender(selectCell.column.columnDef.cell, selectCell.getContext())}
                    </CardAction>
                )}
            </CardHeader>
            {fieldCells.length > 0 && (
                <CardContent>
                    <dl className="flex w-full flex-col gap-1.5">
                        {fieldCells.map((cell) => (
                            <div key={cell.id} className="flex w-full items-start gap-3">
                                <dt className="w-28 shrink-0 text-xs text-muted-foreground">
                                    {headerLabel(table, cell.column)}
                                </dt>
                                <dd className="min-w-0 flex-1 break-words">
                                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                                </dd>
                            </div>
                        ))}
                    </dl>
                </CardContent>
            )}
            {actionsCell && (
                <CardFooter className="justify-start gap-1 py-2">
                    {flexRender(actionsCell.column.columnDef.cell, actionsCell.getContext())}
                </CardFooter>
            )}
        </Card>
    );
}

export function DataTable<TData, TV = unknown>({
    columns,
    data,
    pageSizeOptions = PAGE_SIZE_OPTIONS,
    defaultPageSize = DEFAULT_PAGE_SIZE,
    enableColumnFilters = true,
    toolbar,
    emptyMessage = 'Sin resultados.',
    className,
    enableRowSelection = false,
    rowSelection,
    onRowSelectionChange,
    getRowId,
    columnVisibility,
    onColumnVisibilityChange,
    renderMobileCard,
    scrollX = false,
    manualPagination = false,
    rowCount: serverRowCount,
    pagination: controlledPagination,
    onPaginationChange: onControlledPaginationChange,
}: DataTableProps<TData, TV>) {
    const isMobile = useIsMobile();
    const [sorting, setSorting] = React.useState<SortingState>([]);
    const [columnFilters, setColumnFilters] = React.useState<ColumnFiltersState>([]);
    const [mobileFiltersOpen, setMobileFiltersOpen] = React.useState(false);
    const [internalPagination, setInternalPagination] = React.useState({
        pageIndex: 0,
        pageSize: defaultPageSize,
    });
    const pagination = controlledPagination ?? internalPagination;
    const setPagination = onControlledPaginationChange ?? setInternalPagination;

    const tableColumns = React.useMemo<ColumnDef<TData, TV>[]>(() => {
        const selectColumn: ColumnDef<TData, TV> = {
            id: 'select',
            header: ({ table }) => (
                <Checkbox
                    checked={
                        table.getIsAllPageRowsSelected() ||
                        (table.getIsSomePageRowsSelected() && 'indeterminate')
                    }
                    onCheckedChange={(value) => table.toggleAllPageRowsSelected(!!value)}
                    aria-label="Seleccionar todas"
                />
            ),
            cell: ({ row }) => (
                <Checkbox
                    checked={row.getIsSelected()}
                    onCheckedChange={(value) => row.toggleSelected(!!value)}
                    onClick={(e) => e.stopPropagation()}
                    aria-label="Seleccionar fila"
                />
            ),
            enableSorting: false,
            enableColumnFilter: false,
        };
        const base = enableRowSelection ? [selectColumn, ...columns] : columns;
        const actionsIndex = base.findIndex((column) => column.id === 'actions');
        if (actionsIndex < 0) return base;
        const actionsColumn = base[actionsIndex];
        const rest = base.filter((_, index) => index !== actionsIndex);
        const insertAt = enableRowSelection ? 1 : 0;
        return [...rest.slice(0, insertAt), actionsColumn, ...rest.slice(insertAt)];
    }, [columns, enableRowSelection]);

    const table = useReactTable({
        data,
        columns: tableColumns,
        state: {
            sorting,
            columnFilters,
            pagination,
            ...(rowSelection ? { rowSelection } : {}),
            ...(columnVisibility ? { columnVisibility } : {}),
        },
        onColumnVisibilityChange,
        onSortingChange: setSorting,
        onColumnFiltersChange: setColumnFilters,
        onPaginationChange: setPagination,
        onRowSelectionChange,
        enableRowSelection,
        getRowId: getRowId ? (row) => getRowId(row) : undefined,
        getCoreRowModel: getCoreRowModel(),
        getSortedRowModel: getSortedRowModel(),
        getFilteredRowModel: getFilteredRowModel(),
        ...(manualPagination
            ? { manualPagination: true as const, rowCount: serverRowCount ?? 0 }
            : { getPaginationRowModel: getPaginationRowModel() }),
        autoResetPageIndex: !manualPagination,
    });

    const { pageIndex, pageSize } = table.getState().pagination;
    const pageCount = table.getPageCount();
    const rows = table.getRowModel().rows;
    const rowCount = manualPagination ? (serverRowCount ?? 0) : table.getFilteredRowModel().rows.length;
    const from = rowCount === 0 ? 0 : pageIndex * pageSize + 1;
    const to = Math.min((pageIndex + 1) * pageSize, rowCount);

    const filterCount = columnFilters.length;
    const filterableColumns = table
        .getAllLeafColumns()
        .filter((column) => isFilterableColumn(column, enableColumnFilters));

    const selectAllCheckbox =
        enableRowSelection && isMobile ? (
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
                <Checkbox
                    checked={
                        table.getIsAllPageRowsSelected() ||
                        (table.getIsSomePageRowsSelected() && 'indeterminate')
                    }
                    onCheckedChange={(value) => table.toggleAllPageRowsSelected(!!value)}
                    aria-label="Seleccionar todas"
                />
                Seleccionar página
            </label>
        ) : null;

    return (
        <div className={cn('flex flex-col gap-4', className)}>
            {(toolbar || filterCount > 0 || (isMobile && filterableColumns.length > 0)) && (
                <div className="flex flex-wrap items-center gap-2">
                    {toolbar}
                    {isMobile && filterableColumns.length > 0 && (
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setMobileFiltersOpen((open) => !open)}
                            aria-expanded={mobileFiltersOpen}
                        >
                            <SlidersHorizontal />
                            Filtros{filterCount > 0 ? ` (${filterCount})` : ''}
                            <ChevronDown
                                className={cn('transition-transform', mobileFiltersOpen && 'rotate-180')}
                            />
                        </Button>
                    )}
                    {filterCount > 0 && (
                        <div className="ml-auto flex items-center gap-2 text-xs text-muted-foreground">
                            <span>
                                {filterCount} filtro{filterCount > 1 ? 's' : ''} activo
                                {filterCount > 1 ? 's' : ''}
                            </span>
                            <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="h-7 px-2 text-xs"
                                onClick={() => setColumnFilters([])}
                            >
                                Limpiar
                            </Button>
                        </div>
                    )}
                </div>
            )}

            {isMobile ? (
                <>
                    {filterableColumns.length > 0 && (
                        <Collapsible open={mobileFiltersOpen} onOpenChange={setMobileFiltersOpen}>
                            <CollapsibleTrigger className="sr-only">Filtros</CollapsibleTrigger>
                            <CollapsibleContent>
                                <div className="grid gap-3 rounded-lg border border-border bg-muted/40 p-3">
                                    {filterableColumns.map((column) => (
                                        <div key={column.id} className="grid gap-1.5">
                                            <Label className="text-xs">{headerLabel(table, column)}</Label>
                                            <ColumnFilter column={column} />
                                        </div>
                                    ))}
                                </div>
                            </CollapsibleContent>
                        </Collapsible>
                    )}
                    {selectAllCheckbox}
                    {rows.length > 0 ? (
                        <motion.div
                            className="flex flex-col gap-3"
                            variants={rowStagger}
                            initial="hidden"
                            animate="visible"
                        >
                            {rows.map((row) => (
                                <motion.div key={row.id} variants={rowFade}>
                                    {renderMobileCard ? (
                                        renderMobileCard(row)
                                    ) : (
                                        <DefaultMobileCard row={row} table={table} />
                                    )}
                                </motion.div>
                            ))}
                        </motion.div>
                    ) : (
                        <p className="py-8 text-center text-sm text-muted-foreground">{emptyMessage}</p>
                    )}
                </>
            ) : (
                <div
                    className={cn(
                        'rounded-lg border border-border',
                        scrollX &&
                            'overflow-x-auto [&_[data-slot=table-container]]:w-max [&_[data-slot=table-container]]:min-w-full [&_td]:whitespace-nowrap [&_th]:whitespace-nowrap [&_th]:top-0',
                    )}
                >
                    <Table>
                        <TableHeader>
                            {table.getHeaderGroups().map((headerGroup) => {
                                const hasFilterRow = headerGroup.headers.some((header) =>
                                    isFilterableColumn(header.column, enableColumnFilters),
                                );
                                return (
                                    <React.Fragment key={headerGroup.id}>
                                        <TableRow>
                                            {headerGroup.headers.map((header) => (
                                                <TableHead key={header.id} colSpan={header.colSpan}>
                                                    {header.isPlaceholder ? null : header.column.getCanSort() ? (
                                                        <button
                                                            type="button"
                                                            className="flex cursor-pointer select-none items-center gap-1"
                                                            onClick={header.column.getToggleSortingHandler()}
                                                        >
                                                            {flexRender(
                                                                header.column.columnDef.header,
                                                                header.getContext(),
                                                            )}
                                                            {header.column.getIsSorted() === 'asc' ? (
                                                                <ArrowUp className="size-3.5" />
                                                            ) : header.column.getIsSorted() ===
                                                              'desc' ? (
                                                                <ArrowDown className="size-3.5" />
                                                            ) : (
                                                                <ArrowUpDown className="size-3.5 opacity-50" />
                                                            )}
                                                        </button>
                                                    ) : (
                                                        <div className="flex items-center gap-1">
                                                            {flexRender(
                                                                header.column.columnDef.header,
                                                                header.getContext(),
                                                            )}
                                                        </div>
                                                    )}
                                                </TableHead>
                                            ))}
                                        </TableRow>
                                        {hasFilterRow && (
                                            <TableRow className="border-border bg-muted hover:bg-muted">
                                                {headerGroup.headers.map((header) => (
                                                    <TableHead
                                                        key={`${header.id}-filter`}
                                                        className="top-24 h-auto bg-muted py-1.5 font-normal"
                                                    >
                                                        {isFilterableColumn(
                                                            header.column,
                                                            enableColumnFilters,
                                                        ) && (
                                                            <ColumnFilter
                                                                column={header.column}
                                                                className="h-7"
                                                            />
                                                        )}
                                                    </TableHead>
                                                ))}
                                            </TableRow>
                                        )}
                                    </React.Fragment>
                                );
                            })}
                        </TableHeader>
                        <MotionTableBody variants={rowStagger} initial="hidden" animate="visible">
                            {rows.map((row) => (
                                <MotionTableRow variants={rowFade} key={row.id}>
                                    {row.getVisibleCells().map((cell) => (
                                        <TableCell key={cell.id}>
                                            {flexRender(cell.column.columnDef.cell, cell.getContext())}
                                        </TableCell>
                                    ))}
                                </MotionTableRow>
                            ))}
                        </MotionTableBody>
                    </Table>
                    {rows.length === 0 && (
                        <p className="py-8 text-center text-sm text-muted-foreground">{emptyMessage}</p>
                    )}
                </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
                <div className="flex items-center gap-2">
                    <span>
                        {from}–{to} de {rowCount}
                    </span>
                    <Select
                        value={String(pageSize)}
                        onValueChange={(value) => {
                            table.setPageSize(Number(value));
                        }}
                    >
                        <SelectTrigger className="w-20">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            {pageSizeOptions.map((size) => (
                                <SelectItem key={size} value={String(size)}>
                                    {size}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
                <div className="flex items-center gap-1">
                    <Button
                        variant="outline"
                        size="icon-sm"
                        disabled={!table.getCanPreviousPage()}
                        onClick={() => table.previousPage()}
                        aria-label="Página anterior"
                    >
                        <ChevronLeft />
                    </Button>
                    {pageItems(pageIndex, pageCount).map((item, index) =>
                        item === 'ellipsis' ? (
                            <span key={`ellipsis-${index}`} className="px-1">
                                …
                            </span>
                        ) : (
                            <Button
                                key={item}
                                variant={item === pageIndex ? 'default' : 'outline'}
                                size="icon-sm"
                                onClick={() => table.setPageIndex(item)}
                                aria-current={item === pageIndex ? 'page' : undefined}
                            >
                                {item + 1}
                            </Button>
                        ),
                    )}
                    <Button
                        variant="outline"
                        size="icon-sm"
                        disabled={!table.getCanNextPage()}
                        onClick={() => table.nextPage()}
                        aria-label="Página siguiente"
                    >
                        <ChevronRight />
                    </Button>
                </div>
            </div>
        </div>
    );
}
