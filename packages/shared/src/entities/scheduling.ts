export type VehicleAvailabilityService = {
    id: string;
    label: string;
    estimatedLoad: number;
    source: 'AD_HOC' | 'ROUTE';
    pickupTime: string | null;
};

export type VehicleTimeConflict = {
    id: string;
    label: string;
    pickupTime: string;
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

export type VehicleAvailabilitySummary = {
    vehicleId: string;
    maxCapacity: number | null;
    maxCapacityUnit: string | null;
    scheduledLoad: number;
    estimatedNewLoad: number;
    remainingCapacity: number | null;
    hasCapacity: boolean;
    servicesCount: number;
    timeConflict: VehicleTimeConflict | null;
};
