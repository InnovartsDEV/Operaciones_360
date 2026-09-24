export type DriverCrewMember = {
    id: string;
    driverId: string | null;
    name: string;
    documentNumber: string;
    role: string | null;
    email: string | null;
};

export type Driver = {
    id: string;
    organizationId: string;
    name: string;
    email: string;
    phone: string | null;
    typeDocument: string;
    numberDocument: string;
    isActive: boolean;
    companyId: string | null;
    userId: string | null;
    deletedAt: string | null;
    createdAt: string;
    updatedAt: string;
    crewMembers: DriverCrewMember[];
};
