import {
  Injectable,
  Logger,
  Module,
  type OnApplicationBootstrap,
} from '@nestjs/common';
import { PrismaService } from '../../platform/prisma/prisma.service';
import { OrderWorkflowShadow } from './application/order-workflow-shadow.service';
import { WorkflowDefinitionReader } from './infrastructure/workflow-definition.reader';
import {
  assertOrderWorkflowTemplates,
  ensureOrderWorkflow,
} from './infrastructure/order-workflow-provisioning';

@Injectable()
export class OrderWorkflowBootstrap implements OnApplicationBootstrap {
  private readonly logger = new Logger(OrderWorkflowBootstrap.name);

  constructor(private readonly prisma: PrismaService) {}

  async onApplicationBootstrap(): Promise<void> {
    assertOrderWorkflowTemplates();
    const pending = await this.prisma.organization.findMany({
      where: { workflows: { none: { entityType: 'ORDER', isDefault: true } } },
      select: { id: true },
    });
    for (const organization of pending) {
      await ensureOrderWorkflow(this.prisma, organization.id);
    }
    if (pending.length > 0) {
      this.logger.log(
        `Flujo de solicitudes creado para ${pending.length} empresas`,
      );
    }
  }
}

@Module({
  providers: [
    OrderWorkflowBootstrap,
    WorkflowDefinitionReader,
    OrderWorkflowShadow,
  ],
  exports: [OrderWorkflowShadow],
})
export class OrderWorkflowModule {}
