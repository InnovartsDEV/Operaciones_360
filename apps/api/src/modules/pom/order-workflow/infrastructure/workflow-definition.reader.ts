import { Injectable } from '@nestjs/common';
import type {
  WorkflowDefinition,
  WorkflowEffect,
  WorkflowEffectKind,
  WorkflowEmailRecipients,
  WorkflowParams,
  WorkflowState,
  WorkflowTransition,
} from '@repo/shared';
import { PrismaService } from '../../../platform/prisma/prisma.service';

export type OrderWorkflow = {
  readonly versionId: string;
  readonly definition: WorkflowDefinition;
};

const params = (value: unknown): WorkflowParams | undefined => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return undefined;
  }
  return Object.keys(value).length > 0 ? (value as WorkflowParams) : undefined;
};

const toEffect = (row: {
  effectKey: string;
  params: unknown;
}): WorkflowEffect => {
  const value = (row.params ?? {}) as {
    to?: WorkflowEmailRecipients;
    subject?: string;
    body?: string;
    bodyHtml?: string;
    htmlEnabled?: boolean;
  };
  const bodyHtml = typeof value.bodyHtml === 'string' ? value.bodyHtml : '';
  return {
    kind: row.effectKey as WorkflowEffectKind,
    to: value.to ?? {},
    subject: value.subject ?? '',
    body: value.body ?? '',
    ...(bodyHtml ? { bodyHtml } : {}),
    ...(value.htmlEnabled === true ? { htmlEnabled: true } : {}),
  };
};

@Injectable()
export class WorkflowDefinitionReader {
  private readonly cache = new Map<string, WorkflowDefinition>();

  constructor(private readonly prisma: PrismaService) {}

  async forOrder(
    organizationId: string,
    orderId: string,
  ): Promise<OrderWorkflow | null> {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, organizationId },
      select: { workflowVersionId: true },
    });
    if (!order?.workflowVersionId) return null;
    return {
      versionId: order.workflowVersionId,
      definition: await this.forVersion(
        organizationId,
        order.workflowVersionId,
      ),
    };
  }

  async forVersion(
    organizationId: string,
    versionId: string,
  ): Promise<WorkflowDefinition> {
    const cached = this.cache.get(versionId);
    if (cached) return cached;
    const version = await this.prisma.workflowVersion.findFirstOrThrow({
      where: { id: versionId, organizationId },
      select: {
        status: true,
        workflow: { select: { entityType: true, code: true, name: true } },
        states: {
          orderBy: { position: 'asc' },
          include: { requirements: { orderBy: { position: 'asc' } } },
        },
        transitions: {
          include: {
            requirements: { include: { requirement: true } },
            conditions: { orderBy: { position: 'asc' } },
            effects: { orderBy: { position: 'asc' } },
          },
        },
      },
    });
    const states: WorkflowState[] = version.states.map((state) => ({
      code: state.code,
      name: state.name,
      category: state.category,
      clientName: state.clientName,
      color: state.color,
      isInitial: state.isInitial,
      isFinal: state.isFinal,
      ...(state.mainPath === null ? {} : { mainPath: state.mainPath }),
      requirements: state.requirements.map((requirement) => ({
        code: requirement.code,
        kind: requirement.kind,
        label: requirement.label,
        check: requirement.checkKey ?? undefined,
        params: params(requirement.params),
        permission: requirement.permission ?? undefined,
      })),
    }));
    const transitions: WorkflowTransition[] = version.transitions.map(
      (transition) => ({
        from: transition.fromCode,
        action: transition.action,
        to: transition.toCode,
        label: transition.label,
        trigger: transition.trigger,
        priority: transition.priority,
        permission: transition.permission,
        requires: transition.requirements.map((row) => row.requirement.code),
        when: transition.conditions.map((condition) => ({
          check: condition.checkKey,
          params: params(condition.params),
          negate: condition.negate,
        })),
        requiresReason: transition.requiresReason,
        allowsLoop: transition.allowsLoop,
        ...(transition.effects.length > 0
          ? { effects: transition.effects.map(toEffect) }
          : {}),
      }),
    );
    const definition: WorkflowDefinition = {
      entityType: version.workflow.entityType,
      code: version.workflow.code,
      name: version.workflow.name,
      states,
      transitions,
    };
    if (version.status !== 'DRAFT') this.cache.set(versionId, definition);
    return definition;
  }
}
