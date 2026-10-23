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
    clientId: string | null;
    clientName?: string | null;
    name: string;
    email: string | null;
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
