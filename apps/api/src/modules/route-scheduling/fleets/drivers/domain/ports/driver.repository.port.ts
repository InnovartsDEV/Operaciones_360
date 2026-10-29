import type {
  CreateDriver,
  FleetOwnerFilter,
  UpdateDriver,
} from '@repo/shared';
import type { Driver } from '../entities/driver.entity';

export const DRIVER_REPOSITORY = Symbol('DRIVER_REPOSITORY');

export interface DriverRepositoryPort {
  create(organizationId: string, dto: CreateDriver): Promise<Driver>;
  findAll(organizationId: string, owner?: FleetOwnerFilter): Promise<Driver[]>;
  findById(id: string): Promise<Driver | null>;
  findByDocument(
    organizationId: string,
    typeDocument: string,
    numberDocument: string,
  ): Promise<Driver | null>;
  update(id: string, dto: UpdateDriver): Promise<Driver>;
  setActive(id: string, isActive: boolean): Promise<Driver>;
  remove(id: string): Promise<Driver>;
}
