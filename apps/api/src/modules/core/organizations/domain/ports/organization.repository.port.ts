import type { Organization, OrganizationPage } from '@repo/shared';

export const ORGANIZATION_REPOSITORY = Symbol('ORGANIZATION_REPOSITORY');

export type OrganizationPageQuery = {
  limit: number;
  offset: number;
  search?: string;
  userId?: string;
};

export interface OrganizationRepositoryPort {
  findAll(search?: string): Promise<Organization[]>;
  findPage(query: OrganizationPageQuery): Promise<OrganizationPage>;
  findById(id: string): Promise<Organization | null>;
  findBySlug(slug: string): Promise<Organization | null>;
  ensureAdminMember(organizationId: string, userId: string): Promise<void>;
}
