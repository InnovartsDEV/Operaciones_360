import type {
  TransportationCompanyDocumentType,
  TransportationCompanyEmailType,
  TransportationCompanyPhoneType,
} from '@repo/shared';

export interface TransportationCompanyPhone {
  id: string;
  type: TransportationCompanyPhoneType;
  countryCode: string;
  phone: string;
}

export interface TransportationCompanyEmail {
  id: string;
  type: TransportationCompanyEmailType;
  email: string;
}

export interface TransportationCompany {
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
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  phones: TransportationCompanyPhone[];
  emails: TransportationCompanyEmail[];
}
