import type { Role } from '../entities/role.entity';

export const ROLE_REPOSITORY = Symbol('ROLE_REPOSITORY');

export interface RoleRepositoryPort {
  findAll(organizationId: string): Promise<Role[]>;
  findById(id: string): Promise<Role | null>;
  setActive(id: string, active: boolean): Promise<Role>;
}
