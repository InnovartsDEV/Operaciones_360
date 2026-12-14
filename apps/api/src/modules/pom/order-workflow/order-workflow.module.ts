import {
  Injectable,
  Logger,
  Module,
  type OnApplicationBootstrap,
} from '@nestjs/common';
import { PrismaService } from '../../platform/prisma/prisma.service';
import { MailModule } from '../../platform/mail/mail.module';
import { WorkflowEffectsDispatcher } from './application/workflow-effects.dispatcher';
import { OrderTransitions } from './application/order-transitions.service';
import { OrderRequirements } from './application/order-requirements.service';
import { OrderStages } from './application/order-stages.service';
import { WorkflowEditor } from './application/workflow-editor.service';
import { WorkflowsController } from './infrastructure/http/workflows.controller';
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
  imports: [MailModule],
  controllers: [WorkflowsController],
  providers: [
    WorkflowEditor,
    WorkflowEffectsDispatcher,
    OrderWorkflowBootstrap,
    WorkflowDefinitionReader,
    OrderStages,
    OrderTransitions,
    OrderRequirements,
  ],
  exports: [OrderStages, OrderTransitions, OrderRequirements],
})
export class OrderWorkflowModule {}
