import * as React from 'react';
import {
    type ColumnDef,
    type ColumnFiltersState,
    type OnChangeFn,
    type RowSelectionState,
    flexRender,
    getCoreRowModel,
    getFilteredRowModel,
    getPaginationRowModel,
    getSortedRowModel,
    type SortingState,
    useReactTable,
} from '@tanstack/react-table';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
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

const DEFAULT_PAGE_SIZE_OPTIONS = [5, 10, 15, 20];
const DEFAULT_PAGE_SIZE = 5;

export type DataTableFilterOption = { label: string; value: string };

export type DataTableMeta = {
    filterPlaceholder?: string;
    filterType?: 'text' | 'select';
    filterOptions?: DataTableFilterOption[];
};

const CLEAR_FILTER_VALUE = '__all__';

type DataTableProps<TData, TV> = {
    columns: ColumnDef<TData, TV>[];
    data: TData[];
    pageSizeOptions?: number[];
    defaultPageSize?: number;
    enableColumnFilters?: boolean;
    toolbar?: React.ReactNode;
    emptyMessage?: string;
    className?: string;
    enableRowSelection?: boolean;
    rowSelection?: RowSelectionState;
    onRowSelectionChange?: OnChangeFn<RowSelectionState>;
    getRowId?: (row: TData) => string;
};

function pageItems(pageIndex: number, pageCount: number): (number | 'ellipsis')[] {
    const pages = new Set<number>();
    pages.add(0);
    pages.add(pageCount - 1);
    for (let i = Math.max(0, pageIndex - 1); i <= Math.min(pageCount - 1, pageIndex + 1); i++) {
        pages.add(i);
    }
    const sorted = [...pages].sort((a, b) => a - b);
    const items: (number | 'ellipsis')[] = [];
    let previous = -2;
    for (const page of sorted) {
        if (page - previous > 1) items.push('ellipsis');
        items.push(page);
        previous = page;
    }
    return items;
}

export function DataTable<TData, TV = unknown>({
    columns,
    data,
    pageSizeOptions = DEFAULT_PAGE_SIZE_OPTIONS,
    defaultPageSize = DEFAULT_PAGE_SIZE,
    enableColumnFilters = true,
    toolbar,
    emptyMessage = 'Sin resultados.',
    className,
    enableRowSelection = false,
    rowSelection,
    onRowSelectionChange,
    getRowId,
}: DataTableProps<TData, TV>) {
    const [sorting, setSorting] = React.useState<SortingState>([]);
    const [columnFilters, setColumnFilters] = React.useState<ColumnFiltersState>([]);
    const [pagination, setPagination] = React.useState({
        pageIndex: 0,
        pageSize: defaultPageSize,
    });

    const tableColumns = React.useMemo<ColumnDef<TData, TV>[]>(() => {
        if (!enableRowSelection) return columns;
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
        return [selectColumn, ...columns];
    }, [columns, enableRowSelection]);

    const table = useReactTable({
        data,
        columns: tableColumns,
        state: { sorting, columnFilters, pagination, ...(rowSelection ? { rowSelection } : {}) },
        onSortingChange: setSorting,
        onColumnFiltersChange: setColumnFilters,
        onPaginationChange: setPagination,
        onRowSelectionChange,
        enableRowSelection,
        getRowId: getRowId ? (row) => getRowId(row) : undefined,
        getCoreRowModel: getCoreRowModel(),
        getSortedRowModel: getSortedRowModel(),
        getFilteredRowModel: getFilteredRowModel(),
        getPaginationRowModel: getPaginationRowModel(),
        autoResetPageIndex: true,
    });

    const { pageIndex, pageSize } = table.getState().pagination;
    const pageCount = table.getPageCount();
    const rows = table.getRowModel().rows;
    const rowCount = table.getFilteredRowModel().rows.length;
    const from = rowCount === 0 ? 0 : pageIndex * pageSize + 1;
    const to = Math.min((pageIndex + 1) * pageSize, rowCount);

    const filterCount = columnFilters.length;

    return (
        <div className={cn('flex flex-col gap-4', className)}>
            {(toolbar || filterCount > 0) && (
                <div className="flex flex-wrap items-center gap-2">
                    {toolbar}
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

            <div className="rounded-lg border border-border">
                <Table>
                    <TableHeader>
                        {table.getHeaderGroups().map((headerGroup) => {
                            const filterableHeaders = headerGroup.headers.filter(
                                (header) =>
                                    enableColumnFilters &&
                                    header.column.getCanFilter() &&
                                    header.column.id !== 'actions',
                            );
                            return (
                                <React.Fragment key={headerGroup.id}>
                                    <TableRow>
                                        {headerGroup.headers.map((header) => (
                                            <TableHead key={header.id} colSpan={header.colSpan}>
                                                {header.isPlaceholder ? null : (
                                                    <button
                                                        type="button"
                                                        className={cn(
                                                            'flex items-center gap-1',
                                                            header.column.getCanSort() &&
                                                                'cursor-pointer select-none',
                                                        )}
                                                        onClick={
                                                            header.column.getToggleSortingHandler()
                                                        }
                                                    >
                                                        {flexRender(
                                                            header.column.columnDef.header,
                                                            header.getContext(),
                                                        )}
                                                        {header.column.getCanSort() &&
                                                            (header.column.getIsSorted() ===
                                                            'asc' ? (
                                                                <ArrowUp className="size-3.5" />
                                                            ) : header.column.getIsSorted() ===
                                                              'desc' ? (
                                                                <ArrowDown className="size-3.5" />
                                                            ) : (
                                                                <ArrowUpDown className="size-3.5 opacity-50" />
                                                            ))}
                                                    </button>
                                                )}
                                            </TableHead>
                                        ))}
                                    </TableRow>
                                    {filterableHeaders.length > 0 && (
                                        <TableRow className="border-border bg-muted/40 hover:bg-muted/40">
                                            {headerGroup.headers.map((header) => {
                                                const isFilterable =
                                                    enableColumnFilters &&
                                                    header.column.getCanFilter() &&
                                                    header.column.id !== 'actions';
                                                const meta = header.column.columnDef.meta as
                                                    | DataTableMeta
                                                    | undefined;
                                                return (
                                                    <TableHead
                                                        key={`${header.id}-filter`}
                                                        className="h-auto py-1.5 font-normal"
                                                    >
                                                        {isFilterable &&
                                                            (meta?.filterType === 'select' ? (
                                                                <Select
                                                                    value={
                                                                        (header.column.getFilterValue() as
                                                                            | string
                                                                            | undefined) ??
                                                                        CLEAR_FILTER_VALUE
                                                                    }
                                                                    onValueChange={(value) =>
                                                                        header.column.setFilterValue(
                                                                            value ===
                                                                                CLEAR_FILTER_VALUE
                                                                                ? undefined
                                                                                : value,
                                                                        )
                                                                    }
                                                                >
                                                                    <SelectTrigger
                                                                        className="h-7 w-full text-xs"
                                                                        aria-label={`Filtrar por ${header.column.id}`}
                                                                    >
                                                                        <SelectValue
                                                                            placeholder={
                                                                                meta.filterPlaceholder ??
                                                                                'Todos'
                                                                            }
                                                                        />
                                                                    </SelectTrigger>
                                                                    <SelectContent>
                                                                        <SelectItem
                                                                            value={CLEAR_FILTER_VALUE}
                                                                        >
                                                                            Todos
                                                                        </SelectItem>
                                                                        {meta.filterOptions?.map(
                                                                            (option) => (
                                                                                <SelectItem
                                                                                    key={option.value}
                                                                                    value={option.value}
                                                                                >
                                                                                    {option.label}
                                                                                </SelectItem>
                                                                            ),
                                                                        )}
                                                                    </SelectContent>
                                                                </Select>
                                                            ) : (
                                                                <Input
                                                                    value={
                                                                        (header.column.getFilterValue() as
                                                                            string) ?? ''
                                                                    }
                                                                    onChange={(event) =>
                                                                        header.column.setFilterValue(
                                                                            event.target.value ||
                                                                                undefined,
                                                                        )
                                                                    }
                                                                    placeholder={
                                                                        meta?.filterPlaceholder ??
                                                                        'Filtrar…'
                                                                    }
                                                                    className="h-7 text-xs"
                                                                    aria-label={`Filtrar por ${header.column.id}`}
                                                                />
                                                            ))}
                                                    </TableHead>
                                                );
                                            })}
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
                    <p className="py-8 text-center text-sm text-muted-foreground">
                        {emptyMessage}
                    </p>
                )}
            </div>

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
