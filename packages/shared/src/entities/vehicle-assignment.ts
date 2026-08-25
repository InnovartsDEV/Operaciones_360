export type VehicleAssignment = {
    id: string;
    organizationId: string;
    driverId: string;
    vehicleId: string;
    isActive: boolean;
    deletedAt: string | null;
    createdAt: string;
    updatedAt: string;
};
