import type {
    TransportationCompanyDocumentType,
    TransportationCompanyEmailType,
    TransportationCompanyPhoneType,
} from '../schemas/transportation-company';

export type TransportationCompanyPhone = {
    id: string;
    type: TransportationCompanyPhoneType;
    countryCode: string;
    phone: string;
};

export type TransportationCompanyEmail = {
    id: string;
    type: TransportationCompanyEmailType;
    email: string;
};

export type TransportationCompany = {
    id: string;
    organizationId: string;
    name: string;
    typeDocument: TransportationCompanyDocumentType;
    numberDocument: string;
    country: string;
    deparment: string;
    city: string;
    address: string;
    isOwnFleet: boolean;
    isActive: boolean;
    deletedAt: string | null;
    createdAt: string;
    updatedAt: string;
    phones: TransportationCompanyPhone[];
    emails: TransportationCompanyEmail[];
};
