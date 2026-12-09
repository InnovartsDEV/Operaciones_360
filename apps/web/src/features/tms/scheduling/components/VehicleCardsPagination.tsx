import { ChevronLeft, ChevronRight } from 'lucide-react';
import { pageItems } from '../../../../lib/pagination';
import { VEHICLE_PAGE_SIZES, type VehiclePage } from '../../fleet/lib/vehicle-cards';
import { Button } from '../../../../components/ui/button';
import { Label } from '../../../../components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../../components/ui/select';

const NUMBER_FORMAT = new Intl.NumberFormat('es-CO');

type VehicleCardsPaginationProps = {
    page: Pick<VehiclePage<unknown>, 'pageIndex' | 'pageCount' | 'from' | 'to' | 'total'>;
    pageSize: number;
    fleetTotal: number;
    filtersActive: boolean;
    onPageChange: (pageIndex: number) => void;
    onPageSizeChange: (pageSize: number) => void;
};

export function VehicleCardsPagination({
    page,
    pageSize,
    fleetTotal,
    filtersActive,
    onPageChange,
    onPageSizeChange,
}: VehicleCardsPaginationProps) {
    const { pageIndex, pageCount, from, to, total } = page;
    const noun = total === 1 ? 'vehículo' : 'vehículos';
    const summary = filtersActive
        ? `Mostrando ${NUMBER_FORMAT.format(from)}–${NUMBER_FORMAT.format(to)} de ${NUMBER_FORMAT.format(total)} filtrados · ${NUMBER_FORMAT.format(fleetTotal)} en total`
        : `Mostrando ${NUMBER_FORMAT.format(from)}–${NUMBER_FORMAT.format(to)} de ${NUMBER_FORMAT.format(total)} ${noun}`;

    return (
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
            <p className="text-sm text-muted-foreground" aria-live="polite">
                {summary}
            </p>
            <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2">
                    <Label htmlFor="vehicle-page-size" className="text-xs text-muted-foreground">
                        Por página
                    </Label>
                    <Select value={String(pageSize)} onValueChange={(value) => onPageSizeChange(Number(value))}>
                        <SelectTrigger id="vehicle-page-size" size="sm" className="w-20">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            {VEHICLE_PAGE_SIZES.map((size) => (
                                <SelectItem key={size} value={String(size)}>
                                    {size}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
                {pageCount > 1 && (
                    <nav aria-label="Paginación de vehículos" className="flex items-center gap-1">
                        <Button
                            variant="outline"
                            size="icon-sm"
                            disabled={pageIndex === 0}
                            onClick={() => onPageChange(pageIndex - 1)}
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
                                    onClick={() => onPageChange(item)}
                                    aria-current={item === pageIndex ? 'page' : undefined}
                                    aria-label={`Página ${item + 1}`}
                                >
                                    {item + 1}
                                </Button>
                            ),
                        )}
                        <Button
                            variant="outline"
                            size="icon-sm"
                            disabled={pageIndex >= pageCount - 1}
                            onClick={() => onPageChange(pageIndex + 1)}
                            aria-label="Página siguiente"
                        >
                            <ChevronRight />
                        </Button>
                    </nav>
                )}
            </div>
        </div>
    );
}
