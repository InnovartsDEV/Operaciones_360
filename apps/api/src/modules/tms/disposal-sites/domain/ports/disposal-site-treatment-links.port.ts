import type { DisposalSiteTreatmentLink } from '@repo/shared';

export const DISPOSAL_SITE_TREATMENT_LINKS = Symbol(
  'DISPOSAL_SITE_TREATMENT_LINKS',
);

export interface DisposalSiteTreatmentLinksPort {
  findTreatmentLinks(id: string): Promise<DisposalSiteTreatmentLink[]>;
  countActiveTreatmentLinks(id: string): Promise<number>;
}
