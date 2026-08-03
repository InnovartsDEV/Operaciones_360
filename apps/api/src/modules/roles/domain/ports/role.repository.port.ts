import type { Role } from '../entities/role.entity';

export const ROLE_REPOSITORY = Symbol('ROLE_REPOSITORY');

// Only covers custom (dynamic) roles — the org's organization_role rows.
// Built-in roles (admin/member) are not persisted, they're supplied
// by the application layer directly from lib/access-control.ts.
export interface RoleRepositoryPort {
  findAll(organizationId: string): Promise<Role[]>;
  findById(id: string): Promise<Role | null>;
}
