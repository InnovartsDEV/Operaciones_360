import { Global, Module } from '@nestjs/common';
import { AuthModule } from '@thallesp/nestjs-better-auth';
import { AiToolRegistrar } from './application/tools/ai-tool-registrar';
import { PermissionGate } from './application/tools/permission-gate';

@Global()
@Module({
  imports: [AuthModule],
  providers: [AiToolRegistrar, PermissionGate],
  exports: [AiToolRegistrar, PermissionGate],
})
export class AiToolsHostModule {}
