import { Global, Module } from '@nestjs/common';
import { TreatmentsModule } from '../treatments/treatments.module';
import { ClientGeneratorsModule } from '../../tms/fleets/client-generators/client-generators.module';
import { ORDER_LINE_RULES } from '../../pom/waste-requests/domain/ports/order-line-rules.port';
import { WasteOrderRulesService } from './waste-order-rules.service';

@Global()
@Module({
  imports: [TreatmentsModule, ClientGeneratorsModule],
  providers: [
    WasteOrderRulesService,
    { provide: ORDER_LINE_RULES, useExisting: WasteOrderRulesService },
  ],
  exports: [ORDER_LINE_RULES],
})
export class WasteOrderRulesModule {}
