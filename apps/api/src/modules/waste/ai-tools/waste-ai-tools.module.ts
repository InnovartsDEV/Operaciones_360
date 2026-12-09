import { Module, type OnModuleInit } from '@nestjs/common';
import { TreatmentsModule } from '../treatments/treatments.module';
import {
  AI_TOOL_POSITION,
  AiToolRegistrar,
} from '../../core/ai/application/tools/ai-tool-registrar';
import { TreatmentTools } from './treatment-tools';

@Module({
  imports: [TreatmentsModule],
  providers: [TreatmentTools],
})
export class WasteAiToolsModule implements OnModuleInit {
  constructor(
    private readonly registrar: AiToolRegistrar,
    private readonly treatmentTools: TreatmentTools,
  ) {}

  onModuleInit() {
    this.registrar.register(AI_TOOL_POSITION.treatment, this.treatmentTools);
  }
}
