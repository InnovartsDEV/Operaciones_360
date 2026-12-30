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
    getFacetedRowModel,
    getFacetedUniqueValues,
    getFilteredRowModel,
    getPaginationRowModel,
    getSortedRowModel,
    type SortingState,
    type Table as TanstackTable,
    type VisibilityState,
    useReactTable,
} from '@tanstack/react-table';
import {
    Check,
    ChevronLeft,
    ChevronRight,
    ListFilter,
    X,
    type LucideIcon,
} from 'lucide-react';
import { motion } from 'motion/react';
import { cn } from '@/lib/utils';
import { EmptyState } from '@/components/empty-state';
import { pageItems } from '@/lib/pagination';
import { useIsMobile } from '@/hooks/use-mobile';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
    Command,
    CommandGroup,
    CommandInput,
    CommandItem,
    CommandList,
} from '@/components/ui/command';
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

type DataTableProps<TData, TV> = {
    columns: ColumnDef<TData, TV>[];
    data: TData[];
    pageSizeOptions?: readonly number[];
    defaultPageSize?: number;
    enableColumnFilters?: boolean;
    toolbar?: React.ReactNode;
    emptyMessage?: string;
    emptyTitle?: string;
    emptyAction?: React.ReactNode;
    emptyIcon?: LucideIcon;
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

function normalizeText(value: string) {
    return value
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim();
}

function globalTextFilter<TData>(row: Row<TData>, _columnId: string, filterValue: unknown) {
    const query = normalizeText(String(filterValue ?? ''));
    if (!query) return true;
    const texts: string[] = [];
    for (const cell of row.getVisibleCells()) {
        const value = cell.getValue();
        if (
            value === null ||
            value === undefined ||
            (typeof value !== 'string' && typeof value !== 'number' && typeof value !== 'boolean')
        ) {
            continue;
        }
        const text = String(value);
        texts.push(text);
        const option = columnMeta(cell.column)?.filterOptions?.find((item) => item.value === text);
        if (option) texts.push(option.label);
    }
    const visit = (value: unknown, depth: number) => {
        if (depth > 3 || value === null || value === undefined) return;
        if (typeof value === 'string' || typeof value === 'number') {
            texts.push(String(value));
            return;
        }
        if (Array.isArray(value)) {
            for (const item of value) visit(item, depth + 1);
            return;
        }
        if (typeof value === 'object') {
            for (const item of Object.values(value)) visit(item, depth + 1);
        }
    };
    visit(row.original, 0);
    return texts.some((text) => normalizeText(text).includes(query));
}

function TableTextFilter<TData>({ table }: { table: TanstackTable<TData> }) {
    const rawValue = table.getState().globalFilter;
    const value = typeof rawValue === 'string' ? rawValue : '';
    const normalized = normalizeText(value);

    const uniqueSuggestions = new Map<string, string>();
    for (const column of table.getAllLeafColumns()) {
        if (!isFilterableColumn(column, true)) continue;
        const meta = columnMeta(column);
        if (meta?.filterOptions?.length) {
            for (const option of meta.filterOptions) {
                const key = normalizeText(option.label);
                if (key && !uniqueSuggestions.has(key)) uniqueSuggestions.set(key, option.label);
            }
            continue;
        }
        for (const key of column.getFacetedUniqueValues().keys()) {
            if (key === null || key === undefined || typeof key === 'object') continue;
            const label = String(key).trim();
            if (!label) continue;
            const normalizedKey = normalizeText(label);
            if (normalizedKey && !uniqueSuggestions.has(normalizedKey)) {
                uniqueSuggestions.set(normalizedKey, label);
            }
        }
    }
    const suggestions = [...uniqueSuggestions.values()]
        .sort((a, b) => a.localeCompare(b, 'es'))
        .slice(0, 100);

    const filteredSuggestions = normalized
        ? suggestions.filter((suggestion) => normalizeText(suggestion).includes(normalized))
        : suggestions;
    const showList = normalized.length > 0;

    function setValue(next: string) {
        table.setGlobalFilter(next);
    }

    return (
        <div className="relative w-full max-w-sm">
            <Command
                shouldFilter={false}
                className="h-auto w-full gap-1 rounded-lg! bg-transparent p-0"
            >
                <CommandInput
                    placeholder="Filtrar por texto…"
                    value={value}
                    onValueChange={setValue}
                    aria-label="Filtrar tabla"
                />
                {showList && (
                    <div className="absolute top-full left-0 z-30 mt-1 w-full rounded-lg bg-popover p-1 shadow-md ring-1 ring-foreground/10">
                        <CommandList className="max-h-56">
                            <CommandGroup heading="Sugerencias">
                                {filteredSuggestions.length === 0 && (
                                    <p className="px-2 py-3 text-center text-xs text-muted-foreground">
                                        Sin sugerencias
                                    </p>
                                )}
                                {filteredSuggestions.map((suggestion) => (
                                    <CommandItem
                                        key={suggestion}
                                        value={suggestion}
                                        onSelect={() => setValue(suggestion)}
                                    >
                                        <Check
                                            className={cn(
                                                'size-3.5',
                                                normalizeText(suggestion) === normalized
                                                    ? 'opacity-100'
                                                    : 'opacity-0',
                                            )}
                                        />
                                        <span className="truncate">{suggestion}</span>
                                    </CommandItem>
                                ))}
                            </CommandGroup>
                            <CommandGroup>
                                <CommandItem value="__clear__" onSelect={() => setValue('')}>
                                    <X className="size-3.5" />
                                    Limpiar filtro
                                </CommandItem>
                            </CommandGroup>
                        </CommandList>
                    </div>
                )}
            </Command>
        </div>
    );
}

function headerLabel<TData>(table: TanstackTable<TData>, column: Column<TData, unknown>): string {
    const meta = columnMeta(column);
    if (meta?.mobileLabel) return meta.mobileLabel;
    const header = column.columnDef.header;
    if (typeof header === 'string') return header;
    const flatHeader = table.getFlatHeaders().find((h) => h.column.id === column.id);
    const rendered = flatHeader ? flexRender(header, flatHeader.getContext()) : column.id;
    return typeof rendered === 'string' || typeof rendered === 'number'
        ? String(rendered)
        : column.id;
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
    emptyTitle = 'Sin resultados',
    emptyAction,
    emptyIcon,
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
    const [globalFilter, setGlobalFilter] = React.useState('');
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
            globalFilter,
            pagination,
            ...(rowSelection ? { rowSelection } : {}),
            ...(columnVisibility ? { columnVisibility } : {}),
        },
        onColumnVisibilityChange,
        onSortingChange: setSorting,
        onColumnFiltersChange: setColumnFilters,
        onGlobalFilterChange: (updater) =>
            setGlobalFilter((prev) => {
                const next = typeof updater === 'function' ? updater(prev) : updater;
                return typeof next === 'string' ? next : '';
            }),
        globalFilterFn: globalTextFilter,
        onPaginationChange: setPagination,
        onRowSelectionChange,
        enableRowSelection,
        getRowId: getRowId ? (row) => getRowId(row) : undefined,
        getCoreRowModel: getCoreRowModel(),
        getSortedRowModel: getSortedRowModel(),
        getFilteredRowModel: getFilteredRowModel(),
        getFacetedRowModel: getFacetedRowModel(),
        getFacetedUniqueValues: getFacetedUniqueValues(),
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

    const filterCount =
        columnFilters.length + (typeof globalFilter === 'string' && globalFilter.trim() ? 1 : 0);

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
            {(toolbar || enableColumnFilters || filterCount > 0) && (
                <div className="flex flex-wrap items-center gap-2">
                    {toolbar}
                    {enableColumnFilters && <TableTextFilter table={table} />}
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
                                onClick={() => {
                                    setGlobalFilter('');
                                    setColumnFilters([]);
                                }}
                            >
                                Limpiar
                            </Button>
                        </div>
                    )}
                </div>
            )}

            {isMobile ? (
                <>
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
                        <EmptyState
                            icon={emptyIcon}
                            title={emptyTitle}
                            description={emptyMessage === 'Sin resultados.' ? undefined : emptyMessage}
                            action={emptyAction}
                        />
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
                            {table.getHeaderGroups().map((headerGroup) => (
                                <TableRow key={headerGroup.id}>
                                    {headerGroup.headers.map((header) => (
                                        <TableHead
                                            key={header.id}
                                            colSpan={header.colSpan}
                                            aria-sort={
                                                header.column.getCanSort()
                                                    ? header.column.getIsSorted() === 'asc'
                                                        ? 'ascending'
                                                        : header.column.getIsSorted() === 'desc'
                                                          ? 'descending'
                                                          : 'none'
                                                    : undefined
                                            }
                                        >
                                            {header.isPlaceholder ? null : header.column.getCanSort() ? (
                                                <button
                                                    type="button"
                                                    className="flex min-w-0 cursor-pointer select-none items-center gap-1 rounded-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                                                    onClick={header.column.getToggleSortingHandler()}
                                                >
                                                    {flexRender(
                                                        header.column.columnDef.header,
                                                        header.getContext(),
                                                    )}
                                                    <ListFilter
                                                        className={cn(
                                                            'size-3.5 shrink-0',
                                                            header.column.getIsSorted()
                                                                ? 'text-primary'
                                                                : 'opacity-50',
                                                        )}
                                                        aria-hidden="true"
                                                    />
                                                </button>
                                            ) : (
                                                <div className="flex min-w-0 items-center gap-1">
                                                    {flexRender(
                                                        header.column.columnDef.header,
                                                        header.getContext(),
                                                    )}
                                                </div>
                                            )}
                                        </TableHead>
                                    ))}
                                </TableRow>
                            ))}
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
                        <EmptyState
                            icon={emptyIcon}
                            title={emptyTitle}
                            description={emptyMessage === 'Sin resultados.' ? undefined : emptyMessage}
                            action={emptyAction}
                            className="rounded-none border-0 py-12"
                        />
                    )}
                </div>
            )}

            {rowCount > 0 && (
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
                        <SelectTrigger className="w-20" aria-label="Filas por página">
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
                        className="size-10 sm:size-8"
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
                                className="size-10 sm:size-8"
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
                        className="size-10 sm:size-8"
                        disabled={!table.getCanNextPage()}
                        onClick={() => table.nextPage()}
                        aria-label="Página siguiente"
                    >
                        <ChevronRight />
                    </Button>
                </div>
            </div>
            )}
        </div>
    );
}
