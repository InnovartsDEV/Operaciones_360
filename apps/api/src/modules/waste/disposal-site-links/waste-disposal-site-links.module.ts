import { Global, Module } from '@nestjs/common';
import { DISPOSAL_SITE_TREATMENT_LINKS } from '../../tms/disposal-sites/domain/ports/disposal-site-treatment-links.port';
import { WasteDisposalSiteTreatmentLinks } from './waste-disposal-site-treatment-links';

@Global()
@Module({
  providers: [
    WasteDisposalSiteTreatmentLinks,
    {
      provide: DISPOSAL_SITE_TREATMENT_LINKS,
      useExisting: WasteDisposalSiteTreatmentLinks,
    },
  ],
  exports: [DISPOSAL_SITE_TREATMENT_LINKS],
})
export class WasteDisposalSiteLinksModule {}
