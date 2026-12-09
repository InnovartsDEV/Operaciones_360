import { Search, X } from 'lucide-react';
import {
    ALL_VEHICLE_TYPES,
    DEFAULT_VEHICLE_FILTERS,
    hasActiveVehicleFilters,
    type VehicleFilters as VehicleFiltersValue,
    type VehicleStatusFilter,
} from '../../../../lib/vehicle-filters';
import { Button } from '../../../../components/ui/button';
import { Input } from '../../../../components/ui/input';
import { Label } from '../../../../components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../../components/ui/select';
import { VehicleSortSelect } from './VehicleSortSelect';
import type { VehicleSortKey } from '../../../../lib/vehicle-cards';

type VehicleFiltersProps = {
    filters: VehicleFiltersValue;
    onChange: (filters: VehicleFiltersValue) => void;
    vehicleTypes: readonly { id: string; name: string }[];
    shownCount: number;
    totalCount: number;
    sortKey?: VehicleSortKey;
    onSortChange?: (value: VehicleSortKey) => void;
};

export function VehicleFilters({
    filters,
    onChange,
    vehicleTypes,
    shownCount,
    totalCount,
    sortKey,
    onSortChange,
}: VehicleFiltersProps) {
    const active = hasActiveVehicleFilters(filters);

    return (
        <div className="flex flex-col gap-2">
            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
                <div className="flex flex-col gap-1.5 sm:w-72">
                    <Label htmlFor="vehicle-search">Buscar por placa</Label>
                    <div className="relative">
                        <Search
                            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                            aria-hidden="true"
                        />
                        <Input
                            id="vehicle-search"
                            type="search"
                            placeholder="Escribe la placa…"
                            autoComplete="off"
                            spellCheck={false}
                            maxLength={20}
                            className="pl-9"
                            value={filters.search}
                            onChange={(event) => onChange({ ...filters, search: event.target.value })}
                        />
                    </div>
                </div>

                <div className="flex flex-col gap-1.5 sm:w-44">
                    <Label htmlFor="vehicle-status-filter">Estado</Label>
                    <Select
                        value={filters.status}
                        onValueChange={(value) => onChange({ ...filters, status: value as VehicleStatusFilter })}
                    >
                        <SelectTrigger id="vehicle-status-filter" className="w-full">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">Todos</SelectItem>
                            <SelectItem value="active">Activos</SelectItem>
                            <SelectItem value="inactive">Inactivos</SelectItem>
                        </SelectContent>
                    </Select>
                </div>

                <div className="flex flex-col gap-1.5 sm:w-56">
                    <Label htmlFor="vehicle-type-filter">Tipo de vehículo</Label>
                    <Select value={filters.typeId} onValueChange={(value) => onChange({ ...filters, typeId: value })}>
                        <SelectTrigger id="vehicle-type-filter" className="w-full">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value={ALL_VEHICLE_TYPES}>Todos los tipos</SelectItem>
                            {vehicleTypes.map((type) => (
                                <SelectItem key={type.id} value={type.id}>
                                    {type.name}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>

                {sortKey && onSortChange && <VehicleSortSelect value={sortKey} onChange={onSortChange} />}

                {active && (
                    <Button type="button" variant="ghost" onClick={() => onChange(DEFAULT_VEHICLE_FILTERS)}>
                        <X />
                        Limpiar filtros
                    </Button>
                )}
            </div>

            <p className="min-h-5 text-xs text-muted-foreground" aria-live="polite">
                {active ? `${shownCount} de ${totalCount} ${totalCount === 1 ? 'vehículo' : 'vehículos'}` : ''}
            </p>
        </div>
    );
}
