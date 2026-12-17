import type { Role } from '../entities/role.entity';

export const ROLE_REPOSITORY = Symbol('ROLE_REPOSITORY');

export interface RoleCreateInput {
  name: string;
  permission: Record<string, string[]>;
}

export interface RoleUpdateInput {
  name?: string;
  permission?: Record<string, string[]>;
}

export interface RoleRepositoryPort {
  findAll(organizationId: string): Promise<Role[]>;
  findById(id: string): Promise<Role | null>;
  findByName(organizationId: string, name: string): Promise<Role | null>;
  create(organizationId: string, input: RoleCreateInput): Promise<Role>;
  update(id: string, input: RoleUpdateInput): Promise<Role>;
  setActive(id: string, active: boolean): Promise<Role>;
}
