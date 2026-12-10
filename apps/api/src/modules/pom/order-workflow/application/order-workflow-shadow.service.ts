import { Injectable, Logger } from '@nestjs/common';
import {
  resolveGrantedPermissions,
  type OrderWorkflowAction,
} from '@repo/shared';
import { PrismaService } from '../../../platform/prisma/prisma.service';
import { getEnabledModules } from '../../../../lib/organization-modules';
import { getEffectiveRoles } from '../../../../lib/role-permissions';
import { WorkflowDefinitionReader } from '../infrastructure/workflow-definition.reader';
import {
  orderChecks,
  type OrderCheckFacts,
  type OrderSnapshot,
} from '../domain/order-check-evaluator';
import { judgeShadow, type ShadowVerdict } from '../domain/workflow-shadow';

export type OrderStatusObservation = {
  readonly organizationId: string;
  readonly orderId: string;
  readonly folio: string;
  readonly from: string | null;
  readonly to: string;
  readonly action?: OrderWorkflowAction;
  readonly actorUserId: string | null;
  readonly endpointPermission: string | null;
  readonly snapshot: OrderSnapshot | null;
  readonly facts?: OrderCheckFacts;
};

const PREFIX = '[Workflow]';

@Injectable()
export class OrderWorkflowShadow {
  private readonly logger = new Logger('OrderWorkflowShadow');

  constructor(
    private readonly prisma: PrismaService,
    private readonly reader: WorkflowDefinitionReader,
  ) {}

  async observe(observation: OrderStatusObservation): Promise<void> {
    if (observation.from === observation.to) return;
    try {
      await this.compare(observation);
    } catch (error) {
      this.logger.error(
        `${PREFIX} error ${observation.folio} ${this.describe(observation)}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  private describe(observation: OrderStatusObservation): string {
    return `${observation.action ?? 'manual'} ${observation.from ?? '(entrada)'}→${observation.to}`;
  }

  private async compare(observation: OrderStatusObservation): Promise<void> {
    const workflow = await this.reader.forOrder(
      observation.organizationId,
      observation.orderId,
    );
    const label = `${observation.folio} ${this.describe(observation)}`;
    if (!workflow) {
      this.logger.warn(
        `${PREFIX} diferencia ${label}: la solicitud no tiene flujo`,
      );
      return;
    }
    const checks = orderChecks(observation.snapshot, observation.facts);
    const modules = await getEnabledModules(
      this.prisma,
      observation.organizationId,
    );
    const verdict = judgeShadow(workflow.definition, observation, {
      checks,
      modules,
    });
    const detail = this.verdictDetail(verdict);
    if (detail) {
      this.logger.warn(`${PREFIX} diferencia ${label}: ${detail}`);
      return;
    }
    if (verdict.kind !== 'match') return;
    const required = verdict.transition.permission;
    if (
      required &&
      observation.actorUserId &&
      required !== observation.endpointPermission &&
      !(await this.hasPermission(
        observation.organizationId,
        observation.actorUserId,
        required,
      ))
    ) {
      const expected =
        observation.from === 'BLOQUEADA' && checks['mora-confirmada'] === true;
      this.logger.warn(
        `${PREFIX} ${expected ? 'diferencia esperada (E20)' : 'diferencia'} ${label}: el flujo pide ${required} y el usuario no lo tiene (hoy basta ${observation.endpointPermission ?? 'ningún permiso'})`,
      );
      return;
    }
    this.logger.log(`${PREFIX} ok ${label} (${verdict.transition.action})`);
  }

  private verdictDetail(verdict: ShadowVerdict): string | null {
    switch (verdict.kind) {
      case 'match':
        return null;
      case 'no-exit':
        return `el flujo no tiene la salida ${verdict.action}`;
      case 'other-target':
        return `el flujo iría a ${verdict.transition.to} (${verdict.transition.action}/${verdict.transition.priority})`;
      case 'blocked':
        return `el flujo exige ${verdict.missing.join(', ')}`;
      case 'missing-check':
        return `falta el valor de la comprobación ${verdict.check}`;
    }
  }

  private async hasPermission(
    organizationId: string,
    userId: string,
    permission: string,
  ): Promise<boolean> {
    const member = await this.prisma.member.findUnique({
      where: { organizationId_userId: { organizationId, userId } },
    });
    if (!member) return false;
    const customRoles = await this.prisma.organizationRole.findMany({
      where: { organizationId },
    });
    const effectiveRoles = await getEffectiveRoles(
      this.prisma,
      organizationId,
      customRoles,
    );
    return resolveGrantedPermissions(effectiveRoles, member.role).has(
      permission,
    );
  }
}
