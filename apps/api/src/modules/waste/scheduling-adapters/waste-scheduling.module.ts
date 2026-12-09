import { Global, Module } from '@nestjs/common';
import { TreatmentsModule } from '../treatments/treatments.module';
import { CLIENT_FINAL_DESTINATION_PORT } from '../../tms/domain/ports/client-final-destination.port';
import { CLIENT_WASTE_TYPES_PORT } from '../../tms/domain/ports/client-waste-types.port';
import { SERVICE_WASTE_DETAIL_PORT } from '../../tms/domain/ports/service-waste-detail.port';
import { WASTE_TREATMENT_CATALOG_PORT } from '../../tms/domain/ports/waste-treatment-catalog.port';
import { ClientWasteTypesAdapter } from './client-waste-types.adapter';
import { TreatmentCatalogAdapter } from './treatment-catalog.adapter';
import { WasteRequestClientFinalDestinationAdapter } from './waste-request-client-final-destination.adapter';
import { WasteRequestWasteDetailAdapter } from './waste-request-waste-detail.adapter';

@Global()
@Module({
  imports: [TreatmentsModule],
  providers: [
    { provide: CLIENT_WASTE_TYPES_PORT, useClass: ClientWasteTypesAdapter },
    {
      provide: CLIENT_FINAL_DESTINATION_PORT,
      useClass: WasteRequestClientFinalDestinationAdapter,
    },
    {
      provide: WASTE_TREATMENT_CATALOG_PORT,
      useClass: TreatmentCatalogAdapter,
    },
    {
      provide: SERVICE_WASTE_DETAIL_PORT,
      useClass: WasteRequestWasteDetailAdapter,
    },
  ],
  exports: [
    CLIENT_WASTE_TYPES_PORT,
    CLIENT_FINAL_DESTINATION_PORT,
    WASTE_TREATMENT_CATALOG_PORT,
    SERVICE_WASTE_DETAIL_PORT,
  ],
})
export class WasteSchedulingModule {}
