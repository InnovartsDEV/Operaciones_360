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
    deletedAt: string | null;
    createdAt: string;
    updatedAt: string;
};
