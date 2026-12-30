import { statusBadgeClass, TONE_BADGE_CLASS } from '@/lib/tone-colors';
import { vehicleLabel } from '@repo/shared';
import { memo } from 'react';
import { vehicleNeedsTare, type FixedRoute, type Vehicle } from '@repo/shared';
import { FileText, Gauge, IdCard, Pencil, Trash2, Truck } from 'lucide-react';
import { cn } from '@/lib/utils';
import { summarizeVehicleDocuments, VEHICLE_DOCUMENT_STATUS_CLASS } from '../../fleet/lib/vehicle-documents';
import { Badge } from '../../../../components/ui/badge';
import { Button } from '../../../../components/ui/button';

const MAX_VISIBLE_ROUTES = 2;

type VehicleCardProps = {
    vehicle: Vehicle;
    routes: readonly FixedRoute[];
    typeName: string;
    weighingEnabled: boolean;
    canToggleActive: boolean;
    canUpdate: boolean;
    canDelete: boolean;
    togglePending: boolean;
    onToggleActive: (vehicle: Vehicle) => void;
    onDetail: (vehicle: Vehicle) => void;
    onAvailability: (vehicle: Vehicle) => void;
    onAssign: (vehicle: Vehicle) => void;
    onEdit: (vehicle: Vehicle) => void;
    onDelete: (vehicle: Vehicle) => void;
};

function VehicleCardComponent({
    vehicle,
    routes,
    typeName,
    weighingEnabled,
    canToggleActive,
    canUpdate,
    canDelete,
    togglePending,
    onToggleActive,
    onDetail,
    onAvailability,
    onAssign,
    onEdit,
    onDelete,
}: VehicleCardProps) {
    const docSummary = summarizeVehicleDocuments(vehicle.documents);
    const description = [typeName, vehicle.name].filter((part) => part && part !== '—').join(' · ');
    const statusLabel = vehicle.isActive ? 'Activo' : 'Inactivo';
    const visibleRoutes = routes.slice(0, MAX_VISIBLE_ROUTES);
    const hiddenRoutes = routes.length - visibleRoutes.length;

    return (
        <article
            aria-label={vehicleLabel(vehicle)}
            className="flex h-full flex-col gap-3 rounded-xl border border-border bg-card p-3 text-card-foreground"
        >
            <div className="flex items-center gap-3">
                <div
                    aria-hidden="true"
                    className={cn(
                        'flex size-11 shrink-0 items-center justify-center rounded-lg',
                        vehicle.isActive ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground',
                    )}
                >
                    <Truck className="size-6" />
                </div>
                <div className="min-w-0 flex-1">
                    <p className="truncate font-mono text-sm font-semibold text-foreground">{vehicleLabel(vehicle)}</p>
                    <p className="truncate text-xs text-muted-foreground" title={description || undefined}>
                        {description || 'Sin tipo'}
                    </p>
                </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
                {canToggleActive ? (
                    <Badge variant="outline" className={statusBadgeClass(vehicle.isActive)} asChild>
                        <button type="button" disabled={togglePending} onClick={() => onToggleActive(vehicle)}>
                            {statusLabel}
                        </button>
                    </Badge>
                ) : (
                    <Badge variant="outline" className={statusBadgeClass(vehicle.isActive)}>{statusLabel}</Badge>
                )}
                <Badge asChild className={VEHICLE_DOCUMENT_STATUS_CLASS[docSummary.status]}>
                    <button type="button" onClick={() => onDetail(vehicle)}>
                        {docSummary.label}
                    </button>
                </Badge>
                {weighingEnabled && !vehicle.requiresExitWeighing && (
                    <Badge variant="outline" className={TONE_BADGE_CLASS.zinc}>
                        Sin pesaje de salida
                    </Badge>
                )}
                {weighingEnabled && vehicle.kind === 'VEHICLE' && vehicleNeedsTare(vehicle) && (
                    <Badge variant="outline" className={TONE_BADGE_CLASS.red}>
                        Falta tara
                    </Badge>
                )}
            </div>

            <div className="flex flex-col gap-1">
                {routes.length === 0 && <p className="text-xs text-muted-foreground">Sin rutas asignadas</p>}
                {visibleRoutes.map((route) => (
                    <div
                        key={route.id}
                        className="flex items-center justify-between gap-2 rounded-md border border-border px-2 py-1"
                    >
                        <span className="truncate text-xs text-foreground">{route.name ?? 'Ruta sin nombre'}</span>
                        <span className="shrink-0 text-[11px] text-muted-foreground">{route.weekdays.join(' · ')}</span>
                    </div>
                ))}
                {hiddenRoutes > 0 && (
                    <p className="text-[11px] text-muted-foreground">
                        +{hiddenRoutes} {hiddenRoutes === 1 ? 'ruta más' : 'rutas más'}
                    </p>
                )}
            </div>

            <div className="mt-auto flex items-center justify-end gap-0.5 border-t border-border pt-2">
                <Button variant="ghost" size="icon-sm" title="Detalle y documentos" onClick={() => onDetail(vehicle)}>
                    <FileText />
                    <span className="sr-only">Detalle y documentos</span>
                </Button>
                <Button variant="ghost" size="icon-sm" title="Disponibilidad" onClick={() => onAvailability(vehicle)}>
                    <Gauge />
                    <span className="sr-only">Disponibilidad</span>
                </Button>
                <Button variant="ghost" size="icon-sm" title="Conductores asignados" onClick={() => onAssign(vehicle)}>
                    <IdCard />
                    <span className="sr-only">Conductores asignados</span>
                </Button>
                {canUpdate && (
                    <Button variant="ghost" size="icon-sm" title="Editar" onClick={() => onEdit(vehicle)}>
                        <Pencil />
                        <span className="sr-only">Editar</span>
                    </Button>
                )}
                {canDelete && (
                    <Button
                        variant="ghost"
                        size="icon-sm"
                        title="Eliminar"
                        className="text-destructive hover:text-destructive"
                        onClick={() => onDelete(vehicle)}
                    >
                        <Trash2 />
                        <span className="sr-only">Eliminar</span>
                    </Button>
                )}
            </div>
        </article>
    );
}

export const VehicleCard = memo(VehicleCardComponent);
