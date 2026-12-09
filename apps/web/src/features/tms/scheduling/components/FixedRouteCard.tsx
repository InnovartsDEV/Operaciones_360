import { vehicleLabel } from '@repo/shared';
import type { DisposalSite, Driver, FixedRoute, Vehicle } from '@repo/shared';
import {
    AlertTriangle,
    CalendarRange,
    Factory,
    MapPin,
    Pencil,
    Recycle,
    Trash2,
    Truck,
    User,
    Users,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { WasteTypeChips } from './WasteTypeChips';
import { useBusinessTerms } from '../../../../lib/business-terms';

const dateFormatter = new Intl.DateTimeFormat('es-CO', { day: '2-digit', month: 'short', year: 'numeric' });

function formatValidity(startDate: string | null, endDate: string | null) {
    const format = (value: string) => dateFormatter.format(new Date(`${value.slice(0, 10)}T00:00:00`));
    if (startDate && endDate) return `${format(startDate)} — ${format(endDate)}`;
    if (startDate) return `Desde ${format(startDate)}`;
    if (endDate) return `Hasta ${format(endDate)}`;
    return 'Sin límite de fechas';
}

export function FixedRouteCard({
    route,
    color,
    vehicle,
    driver,
    disposalSite,
    isSelected,
    onSelect,
    canToggleActive,
    onToggleActive,
    canUpdate,
    onEdit,
    canDelete,
    onDelete,
}: {
    route: FixedRoute;
    color: string;
    vehicle: Vehicle | undefined;
    driver: Driver | undefined;
    disposalSite: DisposalSite | undefined;
    isSelected: boolean;
    onSelect: () => void;
    canToggleActive: boolean;
    onToggleActive: () => void;
    canUpdate: boolean;
    onEdit: () => void;
    canDelete: boolean;
    onDelete: () => void;
}) {
    const terms = useBusinessTerms();
    const validity = formatValidity(route.startDate, route.endDate);
    const routeWasteTypes = [
        ...new Map(
            route.stops.flatMap((stop) => stop.wasteTypes ?? []).map((wasteType) => [wasteType.id, wasteType]),
        ).values(),
    ].sort((a, b) => a.name.localeCompare(b.name));
    const stopsWithoutWasteTypes = route.stops.filter((stop) => (stop.wasteTypes ?? []).length === 0).length;

    return (
        <div
            role="button"
            tabIndex={0}
            onClick={onSelect}
            onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelect();
                }
            }}
            className={cn(
                'flex w-full cursor-pointer flex-col gap-2 rounded-lg border bg-card p-3 text-left transition-colors',
                isSelected ? 'border-primary ring-1 ring-primary' : 'border-border hover:border-primary/40',
            )}
        >
            <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                    <span className="mt-0.5 size-2.5 shrink-0 rounded-full" style={{ backgroundColor: color }} />
                    <span className="font-medium text-foreground">{route.name ?? 'Ruta sin nombre'}</span>
                </div>
                {canToggleActive ? (
                    <Badge variant={route.isActive ? 'default' : 'outline'} asChild>
                        <button
                            type="button"
                            onClick={(e) => {
                                e.stopPropagation();
                                onToggleActive();
                            }}
                        >
                            {route.isActive ? 'Activa' : 'Inactiva'}
                        </button>
                    </Badge>
                ) : (
                    <Badge variant={route.isActive ? 'default' : 'outline'}>
                        {route.isActive ? 'Activa' : 'Inactiva'}
                    </Badge>
                )}
            </div>

            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Truck className="size-3.5" />
                <span className="font-mono">
                    {vehicle ? `${vehicleLabel(vehicle)}${vehicle.name ? ` — ${vehicle.name}` : ''}` : 'Sin vehículo'}
                </span>
            </div>

            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <User className="size-3.5" />
                <span>{driver?.name ?? 'Sin conductor'}</span>
            </div>

            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Users className="size-3.5" />
                <span>
                    {route.crew.length > 0
                        ? `${route.crew.length} tripulante${route.crew.length === 1 ? '' : 's'}`
                        : 'Sin tripulación'}
                </span>
            </div>

            <div className="flex flex-wrap gap-1">
                {route.weekdays.map((day) => (
                    <Badge key={day} variant="outline" className="text-[10px]">
                        {day}
                    </Badge>
                ))}
            </div>

            {validity && (
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <CalendarRange className="size-3.5" />
                    <span>{validity}</span>
                </div>
            )}

            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <MapPin className="size-3.5" />
                <span>
                    {route.stops.length} {route.stops.length === 1 ? 'parada' : 'paradas'}
                </span>
            </div>

            <div className="flex items-start gap-1.5 text-xs text-muted-foreground">
                <Recycle className="mt-0.5 size-3.5 shrink-0" />
                <div className="flex min-w-0 flex-col gap-1">
                    <WasteTypeChips wasteTypes={routeWasteTypes} max={3} />
                    {stopsWithoutWasteTypes > 0 && (
                        <span className="flex items-center gap-1 font-medium text-amber-700 dark:text-amber-400">
                            <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
                            {stopsWithoutWasteTypes === 1
                                ? `1 parada sin ${terms.item}`
                                : `${stopsWithoutWasteTypes} paradas sin ${terms.item}`}
                        </span>
                    )}
                </div>
            </div>

            <div className="flex items-center gap-1.5 rounded-md bg-muted px-2 py-1.5 text-xs">
                <Factory className="size-3.5 shrink-0 text-foreground" />
                <span className="text-muted-foreground">Regresa a:</span>
                <span className="font-medium text-foreground">{disposalSite?.name ?? 'Sin sitio de disposición'}</span>
            </div>

            <div className="flex items-center justify-end gap-1 pt-1">
                {canUpdate && (
                    <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={(e) => {
                            e.stopPropagation();
                            onEdit();
                        }}
                    >
                        <Pencil />
                        <span className="sr-only">Editar</span>
                    </Button>
                )}
                {canDelete && (
                    <Button
                        variant="ghost"
                        size="icon-sm"
                        className="text-destructive hover:text-destructive"
                        onClick={(e) => {
                            e.stopPropagation();
                            onDelete();
                        }}
                    >
                        <Trash2 />
                        <span className="sr-only">Eliminar</span>
                    </Button>
                )}
            </div>
        </div>
    );
}
