import type { CreateZone, UpdateZone } from '@repo/shared';
import type { Zone } from '../entities/zone.entity';

export const ZONE_REPOSITORY = Symbol('ZONE_REPOSITORY');

export interface ZoneRepositoryPort {
  create(organizationId: string, dto: CreateZone): Promise<Zone>;
  findAll(organizationId: string): Promise<Zone[]>;
  findById(id: string): Promise<Zone | null>;
  findByCode(organizationId: string, code: string): Promise<Zone | null>;
  update(id: string, dto: UpdateZone): Promise<Zone>;
  // Soft delete: sets deletedAt and returns the updated entity — rows are
  // never hard-deleted.
  remove(id: string): Promise<Zone>;
}
