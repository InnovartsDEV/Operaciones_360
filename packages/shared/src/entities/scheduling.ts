export type VehicleAvailabilityService = {
    id: string;
    label: string;
    estimatedLoad: number;
    source: 'EXCLUSIVE' | 'ROUTE';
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
    scheduledLoad: number;
    estimatedNewLoad: number;
    remainingCapacity: number | null;
    hasCapacity: boolean;
    existingServices: VehicleAvailabilityService[];
    timeConflict: VehicleTimeConflict | null;
};

export type ScheduledWasteRequestService = {
    id: string;
    folio: string;
    vehicleId: string;
    requesterName: string;
    driverName: string | null;
    serviceDate: string;
    pickupTime: string | null;
    durationMinutes: number | null;
};
