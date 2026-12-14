import { Injectable, InternalServerErrorException } from '@nestjs/common';
import {
  findState,
  MODULE_ENABLED_CHECK,
  ORDER_WORKFLOW_ACTIONS,
  type OrderStatusHistoryEntry,
  type OrderWorkflowAction,
  type OrderWorkflowManualExit,
  type OrderWorkflowStages,
  type WorkflowCondition,
  type WorkflowDefinition,
} from '@repo/shared';
import { PrismaService } from '../../../platform/prisma/prisma.service';
import { getEnabledModules } from '../../../../lib/organization-modules';
import { WorkflowDefinitionReader } from '../infrastructure/workflow-definition.reader';

export type OrderStageRef = {
  readonly organizationId: string;
  readonly workflowVersionId: string;
  readonly status: string;
};

@Injectable()
export class OrderStages {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reader: WorkflowDefinitionReader,
  ) {}

  async defaultVersionId(organizationId: string): Promise<string> {
    const found = await this.prisma.workflowVersion.findFirst({
      where: {
        organizationId,
        status: 'PUBLISHED',
        workflow: { organizationId, entityType: 'ORDER', isDefault: true },
      },
      select: { id: true },
    });
    if (!found) {
      throw new InternalServerErrorException(
        'La empresa no tiene un flujo de solicitudes publicado.',
      );
    }
    return found.id;
  }

  async offers(order: OrderStageRef, action: string): Promise<boolean> {
    const definition = await this.reader.forVersion(
      order.organizationId,
      order.workflowVersionId,
    );
    return definition.transitions.some(
      (transition) =>
        transition.from === order.status && transition.action === action,
    );
  }

  async stages(organizationId: string): Promise<OrderWorkflowStages> {
    const versionId = await this.defaultVersionId(organizationId);
    const definition = await this.reader.forVersion(organizationId, versionId);
    const modules = await getEnabledModules(this.prisma, organizationId);
    return {
      workflowVersionId: versionId,
      code: definition.code,
      name: definition.name,
      states: definition.states.map((state) => ({
        code: state.code,
        name: state.name,
        clientName: state.clientName ?? null,
        category: state.category,
        color: state.color ?? null,
        isInitial: state.isInitial ?? false,
        isFinal: state.isFinal ?? false,
        actions: [
          ...new Set(
            definition.transitions
              .filter((transition) => transition.from === state.code)
              .map((transition) => transition.action),
          ),
        ],
        manualExits: manualExits(definition, state.code, modules),
      })),
    };
  }

  async history(
    organizationId: string,
    orderId: string,
  ): Promise<OrderStatusHistoryEntry[]> {
    const rows = await this.prisma.orderStatusChange.findMany({
      where: { organizationId, orderId },
      orderBy: [{ changedAt: 'desc' }, { createdAt: 'desc' }],
    });
    const userIds = [
      ...new Set(
        rows
          .map((row) => row.changedByUserId)
          .filter((id): id is string => id !== null),
      ),
    ];
    const users = userIds.length
      ? await this.prisma.user.findMany({
          where: { id: { in: userIds } },
          select: { id: true, name: true },
        })
      : [];
    const names = new Map(users.map((user) => [user.id, user.name]));
    const entries: OrderStatusHistoryEntry[] = [];
    for (const row of rows) {
      const definition = await this.reader.forVersion(
        organizationId,
        row.workflowVersionId,
      );
      const stateRef = (code: string) => ({
        code,
        name: findState(definition, code)?.name ?? code,
      });
      entries.push({
        id: row.id,
        changedAt: row.changedAt.toISOString(),
        changedByName: row.changedByUserId
          ? (names.get(row.changedByUserId) ?? null)
          : null,
        trigger: row.trigger,
        action: row.action,
        actionLabel: actionLabel(definition, row),
        from: row.fromStatus ? stateRef(row.fromStatus) : null,
        to: stateRef(row.toStatus),
        reason: row.reason,
      });
    }
    return entries;
  }
}

function actionLabel(
  definition: WorkflowDefinition,
  row: { fromStatus: string | null; toStatus: string; action: string | null },
): string | null {
  if (!row.action) return null;
  const catalog =
    ORDER_WORKFLOW_ACTIONS[row.action as OrderWorkflowAction]?.label ?? null;
  const transition = definition.transitions.find(
    (candidate) =>
      candidate.from === row.fromStatus &&
      candidate.action === row.action &&
      candidate.to === row.toStatus,
  );
  return catalog ?? transition?.label ?? row.action;
}

function moduleCondition(condition: WorkflowCondition): boolean {
  return condition.check === MODULE_ENABLED_CHECK;
}

function moduleConditionPasses(
  condition: WorkflowCondition,
  modules: ReadonlySet<string>,
): boolean {
  const enabled = modules.has(String(condition.params?.module ?? ''));
  return condition.negate ? !enabled : enabled;
}

function manualExits(
  definition: WorkflowDefinition,
  from: string,
  modules: ReadonlySet<string>,
): OrderWorkflowManualExit[] {
  const byAction = new Map<string, typeof definition.transitions>();
  for (const transition of definition.transitions) {
    if (
      transition.from !== from ||
      transition.trigger !== 'MANUAL' ||
      ORDER_WORKFLOW_ACTIONS[transition.action as OrderWorkflowAction]
        ?.dedicated
    ) {
      continue;
    }
    byAction.set(transition.action, [
      ...(byAction.get(transition.action) ?? []),
      transition,
    ]);
  }
  const exits: OrderWorkflowManualExit[] = [];
  for (const [action, steps] of byAction) {
    const seen = new Set<string>();
    for (const step of [...steps].sort((a, b) => a.priority - b.priority)) {
      const conditions = step.when ?? [];
      if (
        !conditions
          .filter(moduleCondition)
          .every((condition) => moduleConditionPasses(condition, modules))
      ) {
        continue;
      }
      const certain = conditions.every(moduleCondition);
      if (!seen.has(step.to) && certain) {
        seen.add(step.to);
        exits.push({
          action,
          label: step.label,
          to: step.to,
          permission: step.permission ?? null,
          requiresReason: step.requiresReason ?? false,
        });
      }
      if (certain) break;
    }
  }
  const position = (code: string) =>
    definition.states.findIndex((state) => state.code === code);
  return exits.sort((a, b) => position(a.to) - position(b.to));
}
