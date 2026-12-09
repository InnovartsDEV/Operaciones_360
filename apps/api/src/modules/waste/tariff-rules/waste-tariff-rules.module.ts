import { Global, Module } from '@nestjs/common';
import { TARIFF_ITEM_RULES } from '../../tms/tariffs/domain/ports/tariff-item-rules.port';
import { TARIFF_EXTENSION } from '../../tms/tariffs/domain/ports/tariff-extension.port';
import { WasteTariffRulesService } from './waste-tariff-rules.service';
import { WasteTariffExtension } from './waste-tariff-extension';

@Global()
@Module({
  providers: [
    WasteTariffRulesService,
    WasteTariffExtension,
    { provide: TARIFF_ITEM_RULES, useExisting: WasteTariffRulesService },
    { provide: TARIFF_EXTENSION, useExisting: WasteTariffExtension },
  ],
  exports: [TARIFF_ITEM_RULES, TARIFF_EXTENSION],
})
export class WasteTariffRulesModule {}
