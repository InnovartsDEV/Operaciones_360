import { X } from 'lucide-react';
import {
    ALL_VEHICLE_TYPES,
    DEFAULT_VEHICLE_FILTERS,
    hasActiveVehicleFilters,
    type VehicleFilters as VehicleFiltersValue,
    type VehicleStatusFilter,
} from '../../fleet/lib/vehicle-filters';
import { Button } from '../../../../components/ui/button';
import { SearchInput } from '../../../../components/search-input';
import { Label } from '../../../../components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../../components/ui/select';
import { VehicleSortSelect } from './VehicleSortSelect';
import type { VehicleSortKey } from '../../fleet/lib/vehicle-cards';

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
                    <SearchInput
                        id="vehicle-search"
                        placeholder="Escribe la placa…"
                        autoComplete="off"
                        spellCheck={false}
                        maxLength={20}
                        value={filters.search}
                        onValueChange={(value) => onChange({ ...filters, search: value })}
                        aria-label="Buscar por placa"
                    />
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
