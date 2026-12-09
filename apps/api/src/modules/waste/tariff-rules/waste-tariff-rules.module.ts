import { Global, Module } from '@nestjs/common';
import { TARIFF_ITEM_RULES } from '../../tms/tariffs/domain/ports/tariff-item-rules.port';
import { WasteTariffRulesService } from './waste-tariff-rules.service';

@Global()
@Module({
  providers: [
    WasteTariffRulesService,
    { provide: TARIFF_ITEM_RULES, useExisting: WasteTariffRulesService },
  ],
  exports: [TARIFF_ITEM_RULES],
})
export class WasteTariffRulesModule {}
