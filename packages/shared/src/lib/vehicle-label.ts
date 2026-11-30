export interface VehicleIdentity {
    plate: string | null;
    internalCode?: string | null;
}

export function vehicleLabel(vehicle: VehicleIdentity): string {
    return vehicle.plate ?? vehicle.internalCode ?? '';
}
