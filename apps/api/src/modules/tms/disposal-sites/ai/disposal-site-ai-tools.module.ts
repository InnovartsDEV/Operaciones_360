import { Module, type OnModuleInit } from '@nestjs/common';
import { DisposalSitesModule } from '../disposal-sites.module';
import {
  AI_TOOL_POSITION,
  AiToolRegistrar,
} from '../../../core/ai/application/tools/ai-tool-registrar';
import { DisposalSiteTools } from './disposal-site-tools';

@Module({
  imports: [DisposalSitesModule],
  providers: [DisposalSiteTools],
})
export class DisposalSiteAiToolsModule implements OnModuleInit {
  constructor(
    private readonly registrar: AiToolRegistrar,
    private readonly disposalSiteTools: DisposalSiteTools,
  ) {}

  onModuleInit() {
    this.registrar.register(
      AI_TOOL_POSITION.disposalSite,
      this.disposalSiteTools,
    );
  }
}
