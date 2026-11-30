import { vehicleLabel } from '@repo/shared';
import { normalizePlate } from '@repo/shared';
import type { Vehicle } from '@repo/shared';

export type VehicleStatusFilter = 'all' | 'active' | 'inactive';

export type VehicleFilters = {
    search: string;
    status: VehicleStatusFilter;
    typeId: string;
};

export const ALL_VEHICLE_TYPES = 'all';

export const DEFAULT_VEHICLE_FILTERS: VehicleFilters = {
    search: '',
    status: 'all',
    typeId: ALL_VEHICLE_TYPES,
};

export function hasActiveVehicleFilters(filters: VehicleFilters): boolean {
    return (
        normalizePlate(filters.search) !== '' ||
        filters.status !== DEFAULT_VEHICLE_FILTERS.status ||
        filters.typeId !== DEFAULT_VEHICLE_FILTERS.typeId
    );
}

export function filterVehicles(vehicles: readonly Vehicle[], filters: VehicleFilters): Vehicle[] {
    const term = normalizePlate(filters.search);
    return vehicles.filter((vehicle) => {
        if (term && !normalizePlate(vehicleLabel(vehicle)).includes(term)) return false;
        if (filters.status === 'active' && !vehicle.isActive) return false;
        if (filters.status === 'inactive' && vehicle.isActive) return false;
        if (filters.typeId !== ALL_VEHICLE_TYPES && vehicle.vehicleTypeId !== filters.typeId) return false;
        return true;
    });
}
