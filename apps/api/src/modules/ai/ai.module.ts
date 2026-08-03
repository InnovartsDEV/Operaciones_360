import { Module } from '@nestjs/common';
import { AuthModule } from '@thallesp/nestjs-better-auth';
import { MembersModule } from '../members/members.module';
import { AreasModule } from '../areas/areas.module';
import { RolesModule } from '../roles/roles.module';
import { ParametersModule } from '../parameters/parameters.module';
import { AuditModule } from '../audit/audit.module';
import { LLM_PORT } from './domain/ports/llm.port';
import { OpenAiLlmAdapter } from './infrastructure/llm/openai-llm.adapter';
import { AiController } from './infrastructure/http/ai.controller';
import { AiService } from './application/ai.service';
import { CompanyTools } from './application/tools/company-tools';
import { PermissionGate } from './application/tools/permission-gate';

// LLM provider behind a port (LLM_PORT) — swap OpenAI for another provider
// by replacing OpenAiLlmAdapter, the rest of the module stays unchanged.
@Module({
  imports: [
    AuthModule,
    MembersModule,
    AreasModule,
    RolesModule,
    ParametersModule,
    AuditModule,
  ],
  controllers: [AiController],
  providers: [
    AiService,
    CompanyTools,
    PermissionGate,
    { provide: LLM_PORT, useClass: OpenAiLlmAdapter },
  ],
})
export class AiModule {}
