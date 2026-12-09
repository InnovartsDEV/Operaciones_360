import type { DisposalSiteTreatmentLinksPort } from './ports/disposal-site-treatment-links.port';

export const NEUTRAL_DISPOSAL_SITE_TREATMENT_LINKS: DisposalSiteTreatmentLinksPort =
  {
    findTreatmentLinks: () => Promise.resolve([]),
    countActiveTreatmentLinks: () => Promise.resolve(0),
  };
