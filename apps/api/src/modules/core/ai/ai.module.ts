import { AxleConfigurationsModule } from '../../parameters/axle-configurations/axle-configurations.module';
import { Module } from '@nestjs/common';
import { AuthModule } from '@thallesp/nestjs-better-auth';
import { MembersModule } from '../members/members.module';
import { AreasModule } from '../areas/areas.module';
import { RolesModule } from '../roles/roles.module';
import { ParametersModule } from '../parameters/parameters.module';
import { WasteTypesModule } from '../../parameters/waste-types/waste-types.module';
import { ZonesModule } from '../zones/zones.module';
import { ScalesModule } from '../../parameters/scales/scales.module';
import { DisposalSitesModule } from '../../parameters/disposal-sites/disposal-sites.module';
import { RouteSchedulingModule } from '../../route-scheduling/route-scheduling.module';
import { ClientsModule } from '../../bioger-360/clients/clients.module';
import { TariffsModule } from '../../bioger-360/tariffs/tariffs.module';
import { TreatmentsModule } from '../../bioger-360/treatments/treatments.module';
import { WasteRequestsModule } from '../../bioger-360/waste-requests/waste-requests.module';
import { AuditModule } from '../audit/audit.module';
import { LLM_PORT } from './domain/ports/llm.port';
import { OpenAiLlmAdapter } from './infrastructure/llm/openai-llm.adapter';
import { VISION_EXTRACTION_PORT } from './domain/ports/vision-extraction.port';
import { OpenAiVisionAdapter } from './infrastructure/llm/openai-vision.adapter';
import { AiOcrController } from './infrastructure/http/ai-ocr.controller';
import { VehicleRegistrationCardOcrService } from './application/ocr/vehicle-registration-card-ocr.service';
import { AiController } from './infrastructure/http/ai.controller';
import { AiService } from './application/ai.service';
import { CompanyTools } from './application/tools/company-tools';
import { ZoneTools } from './application/tools/zone-tools';
import { ScaleTools } from './application/tools/scale-tools';
import { DisposalSiteTools } from './application/tools/disposal-site-tools';
import { VehicleTools } from './application/tools/vehicle-tools';
import { FixedRouteTools } from './application/tools/fixed-route-tools';
import { ClientTools } from './application/tools/client-tools';
import { TariffTools } from './application/tools/tariff-tools';
import { TreatmentTools } from './application/tools/treatment-tools';
import { WasteRequestTools } from './application/tools/waste-request-tools';
import { PermissionGate } from './application/tools/permission-gate';
import { ToolRegistry } from './application/tools/tool-registry';

@Module({
  imports: [
    AuthModule,
    MembersModule,
    AreasModule,
    RolesModule,
    ParametersModule,
    WasteTypesModule,
    AxleConfigurationsModule,
    ZonesModule,
    ScalesModule,
    DisposalSitesModule,
    RouteSchedulingModule,
    ClientsModule,
    TariffsModule,
    TreatmentsModule,
    WasteRequestsModule,
    AuditModule,
  ],
  controllers: [AiController, AiOcrController],
  providers: [
    AiService,
    CompanyTools,
    ZoneTools,
    ScaleTools,
    DisposalSiteTools,
    VehicleTools,
    FixedRouteTools,
    ClientTools,
    TariffTools,
    TreatmentTools,
    WasteRequestTools,
    PermissionGate,
    ToolRegistry,
    VehicleRegistrationCardOcrService,
    { provide: LLM_PORT, useClass: OpenAiLlmAdapter },
    { provide: VISION_EXTRACTION_PORT, useClass: OpenAiVisionAdapter },
  ],
})
export class AiModule {}
