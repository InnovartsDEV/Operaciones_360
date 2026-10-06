import type {
  CreateDisposalSite,
  DisposalSiteTreatmentLink,
  UpdateDisposalSite,
} from '@repo/shared';
import type { DisposalSite } from '../entities/disposal-site.entity';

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
  findTreatmentLinks(id: string): Promise<DisposalSiteTreatmentLink[]>;
  countActiveTreatmentLinks(id: string): Promise<number>;
}
