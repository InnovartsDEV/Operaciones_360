import { statusBadgeClass } from '@/lib/tone-colors';
import { vehicleLabel } from '@repo/shared';
import type { DisposalSite, Driver, FixedRoute, Vehicle } from '@repo/shared';
import { Factory, MapPin, Truck, User } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';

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
}) {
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
                'flex w-full cursor-pointer flex-col gap-1.5 rounded-md border bg-card p-2.5 text-left transition-colors',
                isSelected ? 'border-primary ring-1 ring-primary' : 'border-border hover:border-primary/40',
            )}
        >
            <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                    <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: color }} />
                    <span className="truncate text-sm font-medium text-foreground">
                        {route.name ?? 'Ruta sin nombre'}
                    </span>
                </div>
                {canToggleActive ? (
                    <Badge variant="outline" className={statusBadgeClass(route.isActive)} asChild>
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
                    <Badge variant="outline" className={statusBadgeClass(route.isActive)}>
                        {route.isActive ? 'Activa' : 'Inactiva'}
                    </Badge>
                )}
            </div>

            <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
                <span className="flex min-w-0 items-center gap-1">
                    <Truck className="size-3.5 shrink-0" />
                    <span className="truncate font-mono">
                        {vehicle ? vehicleLabel(vehicle) : 'Sin vehículo'}
                    </span>
                </span>
                <span className="flex min-w-0 items-center gap-1">
                    <User className="size-3.5 shrink-0" />
                    <span className="truncate">{driver?.name ?? 'Sin conductor'}</span>
                </span>
            </div>

            <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                {route.weekdays.map((day) => (
                    <Badge key={day} variant="outline" className="px-1.5 py-0 text-[10px]">
                        {day}
                    </Badge>
                ))}
                <span className="flex items-center gap-1">
                    <MapPin className="size-3.5 shrink-0" />
                    {route.stops.length} {route.stops.length === 1 ? 'parada' : 'paradas'}
                </span>
                {disposalSite && (
                    <span className="flex min-w-0 items-center gap-1">
                        <Factory className="size-3.5 shrink-0" />
                        <span className="truncate">{disposalSite.name}</span>
                    </span>
                )}
            </div>
        </div>
    );
}
