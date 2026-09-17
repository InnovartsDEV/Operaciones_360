export type VehicleAvailabilityService = {
    id: string;
    label: string;
    estimatedLoad: number;
    source: 'AD_HOC' | 'ROUTE';
};

export type VehicleTimeConflict = {
    id: string;
    label: string;
    pickupTime: string;
    durationMinutes: number;
};

export type VehicleAvailability = {
    vehicleId: string;
    date: string;
    maxCapacity: number | null;
    maxCapacityUnit: string | null;
    scheduledLoad: number;
    estimatedNewLoad: number;
    remainingCapacity: number | null;
    hasCapacity: boolean;
    existingServices: VehicleAvailabilityService[];
    timeConflict: VehicleTimeConflict | null;
};
