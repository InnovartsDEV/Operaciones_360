export type TransportationCompany = {
    id: string;
    organizationId: string;
    name: string;
    email: string;
    phone: string | null;
    typeDocument: string;
    numberDocument: string;
    country: string;
    deparment: string;
    city: string;
    address: string;
    isActive: boolean;
    deletedAt: string | null;
    createdAt: string;
    updatedAt: string;
};
