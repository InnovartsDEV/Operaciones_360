import type { CreateArea, UpdateArea } from '@repo/shared';
import type { Area } from '../entities/area.entity';

export const AREA_REPOSITORY = Symbol('AREA_REPOSITORY');

export interface AreaRepositoryPort {
  create(organizationId: string, dto: CreateArea): Promise<Area>;
  findAll(organizationId: string): Promise<Area[]>;
  findById(id: string): Promise<Area | null>;
  update(id: string, dto: UpdateArea): Promise<Area>;
  // Soft delete: sets deletedAt and returns the updated entity — rows are
  // never hard-deleted.
  remove(id: string): Promise<Area>;
}
