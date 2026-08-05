import type { Organization } from '@repo/shared';

export const ORGANIZATION_REPOSITORY = Symbol('ORGANIZATION_REPOSITORY');

export interface OrganizationRepositoryPort {
  findAll(): Promise<Organization[]>;
  findById(id: string): Promise<Organization | null>;
  findBySlug(slug: string): Promise<Organization | null>;
  ensureAdminMember(organizationId: string, userId: string): Promise<void>;
}
