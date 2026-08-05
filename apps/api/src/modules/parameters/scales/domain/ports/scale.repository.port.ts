import type { CreateScale, UpdateScale } from '@repo/shared';
import type { Scale } from '../entities/scale.entity';

export const SCALE_REPOSITORY = Symbol('SCALE_REPOSITORY');

export interface ScaleRepositoryPort {
  create(organizationId: string, dto: CreateScale): Promise<Scale>;
  findAll(organizationId: string): Promise<Scale[]>;
  findById(id: string): Promise<Scale | null>;
  findByCode(organizationId: string, code: string): Promise<Scale | null>;
  update(id: string, dto: UpdateScale): Promise<Scale>;
  // Soft delete: sets deletedAt and returns the updated entity — rows are
  // never hard-deleted.
  remove(id: string): Promise<Scale>;
}
