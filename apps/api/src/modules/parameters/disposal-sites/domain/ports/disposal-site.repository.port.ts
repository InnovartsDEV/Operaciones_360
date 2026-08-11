import type { CreateDisposalSite, UpdateDisposalSite } from '@repo/shared';
import type {
  DisposalSite,
  DisposalSiteWasteTypeLink,
} from '../entities/disposal-site.entity';

export const DISPOSAL_SITE_REPOSITORY = Symbol('DISPOSAL_SITE_REPOSITORY');

export interface DisposalSiteRepositoryPort {
  create(
    organizationId: string,
    dto: CreateDisposalSite,
  ): Promise<DisposalSite>;
  findAll(organizationId: string): Promise<DisposalSite[]>;
  findById(id: string): Promise<DisposalSite | null>;
  findByCode(
    organizationId: string,
    code: string,
  ): Promise<DisposalSite | null>;
  update(id: string, dto: UpdateDisposalSite): Promise<DisposalSite>;
  remove(id: string): Promise<DisposalSite>;
  listWasteTypes(id: string): Promise<DisposalSiteWasteTypeLink[]>;
  assignWasteType(id: string, wasteTypeId: string): Promise<void>;
  unassignWasteType(id: string, wasteTypeId: string): Promise<void>;
}
