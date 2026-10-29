import type {
  CreateTransportationCompany,
  UpdateTransportationCompany,
} from '@repo/shared';
import type { TransportationCompany } from '../entities/transportation-company.entity';

export const TRANSPORTATION_COMPANY_REPOSITORY = Symbol(
  'TRANSPORTATION_COMPANY_REPOSITORY',
);

export interface TransportationCompanyRepositoryPort {
  create(
    organizationId: string,
    dto: CreateTransportationCompany,
  ): Promise<TransportationCompany>;
  findAll(organizationId: string): Promise<TransportationCompany[]>;
  findById(id: string): Promise<TransportationCompany | null>;
  findByDocument(
    organizationId: string,
    typeDocument: string,
    numberDocument: string,
  ): Promise<TransportationCompany | null>;
  update(
    id: string,
    dto: UpdateTransportationCompany,
  ): Promise<TransportationCompany>;
  setActive(id: string, isActive: boolean): Promise<TransportationCompany>;
  remove(id: string): Promise<TransportationCompany>;
}
