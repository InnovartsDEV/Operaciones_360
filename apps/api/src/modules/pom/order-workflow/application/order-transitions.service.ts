import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  ORDER_WORKFLOW_ACTIONS,
  type OrderWorkflowAction,
  WorkflowCheckMissingError,
  findState,
  isRequirementMet,
  type OrderWorkflowActionView,
  type OrderWorkflowStages,
  type OrderWorkflowView,
  resolveGrantedPermissions,
  type WasteRequestStatus,
  type WorkflowContext,
  type WorkflowDefinition,
  type WorkflowStateCategory,
  type WorkflowTransition,
} from '@repo/shared';
import { PrismaService } from '../../../platform/prisma/prisma.service';
import { getEnabledModules } from '../../../../lib/organization-modules';
import { getEffectiveRoles } from '../../../../lib/role-permissions';
import { WorkflowDefinitionReader } from '../infrastructure/workflow-definition.reader';
import { OrderStages, type OrderStageRef } from './order-stages.service';
import {
  activeRequirementChecks,
  currentStageEntryId,
  manualRequirementsDone,
} from '../infrastructure/order-requirement-checks';
import {
  orderChecks,
  type OrderCheckFacts,
  type OrderSnapshot,
} from '../domain/order-check-evaluator';
import {
  decideManualTarget,
  decideOrderTransition,
  manualActionsFrom,
  orderStatusEffect,
  requirementsSnapshot,
  type OrderTransitionOutcome,
  type OrderTransitionRecord,
} from '../domain/order-transition';

function actionVerb(transition: WorkflowTransition): string {
  const spec = ORDER_WORKFLOW_ACTIONS[transition.action as OrderWorkflowAction];
  return spec && !spec.dedicated ? spec.label : transition.label;
}

export type OrderTransitionInput = {
  readonly organizationId: string;
  readonly orderId: string | null;
  readonly workflowVersionId: string;
  readonly from: string | null;
  readonly action?: string;
  readonly to?: string;
  readonly actorUserId: string | null;
  readonly endpointPermission: string | null;
  readonly snapshot: OrderSnapshot | null;
  readonly facts?: OrderCheckFacts;
};

export type ResolvedOrderTransition = {
  readonly action: string;
  readonly to: WasteRequestStatus;
  readonly category: WorkflowStateCategory;
  readonly transition: WorkflowTransition;
  readonly record: OrderTransitionRecord;
};

export type { OrderTransitionRecord };

export type OrderManualOptionInput = OrderStageRef & {
  readonly id: string;
  readonly to?: string;
  readonly action?: string;
  readonly snapshot: OrderSnapshot;
};

@Injectable()
export class OrderTransitions {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reader: WorkflowDefinitionReader,
    private readonly orderStages: OrderStages,
  ) {}

  offers(order: OrderStageRef, action: string): Promise<boolean> {
    return this.orderStages.offers(order, action);
  }

  stages(organizationId: string): Promise<OrderWorkflowStages> {
    return this.orderStages.stages(organizationId);
  }

  history(organizationId: string, orderId: string) {
    return this.orderStages.history(organizationId, orderId);
  }

  defaultVersionId(organizationId: string): Promise<string> {
    return this.orderStages.defaultVersionId(organizationId);
  }

  async definitionFor(
    organizationId: string,
    workflowVersionId: string,
  ): Promise<WorkflowDefinition> {
    return this.reader.forVersion(organizationId, workflowVersionId);
  }

  async manualOption(
    input: OrderManualOptionInput,
  ): Promise<WorkflowTransition> {
    const definition = await this.definitionFor(
      input.organizationId,
      input.workflowVersionId,
    );
    const ctx = await this.context({
      organizationId: input.organizationId,
      orderId: input.id,
      from: input.status,
      snapshot: input.snapshot,
    });
    const transitionInput: OrderTransitionInput = {
      organizationId: input.organizationId,
      orderId: input.id,
      workflowVersionId: input.workflowVersionId,
      from: input.status,
      action: input.action,
      to: input.to,
      actorUserId: null,
      endpointPermission: null,
      snapshot: input.snapshot,
    };
    const outcome = this.decide(definition, transitionInput, ctx);
    if (
      outcome.kind === 'unavailable' ||
      (input.to !== undefined && outcome.transition.to !== input.to)
    ) {
      throw new BadRequestException(
        input.to !== undefined
          ? `Transición de estado no permitida: ${input.status} → ${input.to}.`
          : this.unavailableMessage(
              definition,
              transitionInput,
              outcome.kind === 'unavailable'
                ? outcome.action
                : (input.action ?? null),
            ),
      );
    }
    return outcome.transition;
  }

  async context(
    input: Pick<
      OrderTransitionInput,
      'organizationId' | 'orderId' | 'from' | 'snapshot' | 'facts'
    >,
  ): Promise<WorkflowContext> {
    const modules = await getEnabledModules(this.prisma, input.organizationId);
    const manualDone =
      input.orderId && input.from
        ? await manualRequirementsDone(
            this.prisma,
            input.orderId,
            await currentStageEntryId(this.prisma, input.orderId, input.from),
          )
        : new Set<string>();
    return {
      checks: orderChecks(input.snapshot, input.facts),
      modules,
      manualDone,
    };
  }

  async resolve(input: OrderTransitionInput): Promise<ResolvedOrderTransition> {
    const definition = await this.definitionFor(
      input.organizationId,
      input.workflowVersionId,
    );
    const ctx = await this.context(input);
    const outcome = this.decide(definition, input, ctx);
    if (outcome.kind === 'unavailable') {
      throw new BadRequestException(
        this.unavailableMessage(definition, input, outcome.action),
      );
    }
    if (outcome.kind === 'blocked') {
      throw new UnprocessableEntityException(
        `No se puede ${actionVerb(outcome.transition).toLowerCase()}: falta ${outcome.missing
          .map((requirement) => requirement.label.toLowerCase())
          .join(', ')}.`,
      );
    }
    await this.assertPermission(input, outcome.transition);
    return {
      action: outcome.action,
      to: outcome.transition.to as WasteRequestStatus,
      category: outcome.target.category,
      transition: outcome.transition,
      record: {
        action: outcome.action,
        trigger: outcome.transition.trigger,
        requirementsSnapshot: requirementsSnapshot(definition, input.from, ctx),
        effect: orderStatusEffect(outcome.target.category, outcome.action),
        effects: outcome.transition.effects ?? [],
      },
    };
  }

  async hasPermission(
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

  async view(input: {
    readonly organizationId: string;
    readonly orderId: string;
    readonly workflowVersionId: string;
    readonly status: string;
    readonly actorUserId: string | null;
    readonly snapshot: OrderSnapshot;
  }): Promise<OrderWorkflowView> {
    const definition = await this.definitionFor(
      input.organizationId,
      input.workflowVersionId,
    );
    const state = findState(definition, input.status);
    if (!state) {
      throw new InternalServerErrorException(
        `La etapa ${input.status} no existe en el flujo de la solicitud.`,
      );
    }
    const ctx = await this.context({
      organizationId: input.organizationId,
      orderId: input.orderId,
      from: input.status,
      snapshot: input.snapshot,
    });
    const entryId = await currentStageEntryId(
      this.prisma,
      input.orderId,
      input.status,
    );
    const checked = await activeRequirementChecks(
      this.prisma,
      input.orderId,
      entryId,
    );
    const requirements = (state.requirements ?? []).map((requirement) => {
      const mark = checked.get(requirement.code);
      let met: boolean | null;
      try {
        met = isRequirementMet(requirement, ctx);
      } catch (error) {
        if (!(error instanceof WorkflowCheckMissingError)) throw error;
        met = null;
      }
      return {
        code: requirement.code,
        label: requirement.label,
        kind: requirement.kind,
        met,
        permission: requirement.permission ?? null,
        checkedAt: mark?.checkedAt.toISOString() ?? null,
        checkedByUserId: mark?.checkedByUserId ?? null,
        note: mark?.note ?? null,
      };
    });
    const actions: OrderWorkflowActionView[] = [];
    for (const action of manualActionsFrom(definition, input.status)) {
      const outcome = this.decide(
        definition,
        {
          ...input,
          from: input.status,
          action,
          endpointPermission: null,
        },
        ctx,
      );
      if (outcome.kind === 'unavailable') continue;
      const permission = outcome.transition.permission ?? null;
      actions.push({
        action,
        label: outcome.transition.label,
        to: outcome.transition.to,
        toName:
          findState(definition, outcome.transition.to)?.name ??
          outcome.transition.to,
        requiresReason: outcome.transition.requiresReason ?? false,
        permission,
        allowed:
          !permission ||
          (input.actorUserId !== null &&
            (await this.hasPermission(
              input.organizationId,
              input.actorUserId,
              permission,
            ))),
        missing: outcome.kind === 'blocked' ? outcome.missing : [],
      });
    }
    const position = (code: string) =>
      definition.states.findIndex((candidate) => candidate.code === code);
    actions.sort((a, b) => position(a.to) - position(b.to));
    return {
      status: state.code,
      name: state.name,
      category: state.category,
      workflowVersionId: input.workflowVersionId,
      stages: definition.states.map((candidate) => ({
        code: candidate.code,
        name: candidate.name,
        clientName: candidate.clientName ?? null,
        category: candidate.category,
        color: candidate.color ?? null,
      })),
      offeredActions: [
        ...new Set(
          definition.transitions
            .filter((transition) => transition.from === input.status)
            .map((transition) => transition.action),
        ),
      ],
      requirements,
      actions,
    };
  }

  private decide(
    definition: WorkflowDefinition,
    input: OrderTransitionInput,
    ctx: WorkflowContext,
  ): OrderTransitionOutcome {
    try {
      if (input.action) {
        return decideOrderTransition(definition, input.from, input.action, ctx);
      }
      if (input.from === null || input.to === undefined) {
        throw new Error('Una transición necesita una acción o un destino');
      }
      return decideManualTarget(definition, input.from, input.to, ctx);
    } catch (error) {
      if (error instanceof WorkflowCheckMissingError) {
        throw new InternalServerErrorException(
          `No se pudo evaluar el flujo de la solicitud: ${error.message}`,
        );
      }
      throw error;
    }
  }

  private unavailableMessage(
    definition: WorkflowDefinition,
    input: OrderTransitionInput,
    action: string | null,
  ): string {
    if (input.to !== undefined) {
      return `Transición de estado no permitida: ${input.from} → ${input.to}.`;
    }
    const from =
      input.from === null
        ? 'registro'
        : (findState(definition, input.from)?.name ?? input.from);
    const found = definition.transitions.find(
      (transition) => transition.action === action,
    );
    const label = found ? actionVerb(found) : action;
    return `La acción "${label}" no está disponible para una solicitud en ${from}.`;
  }

  private async assertPermission(
    input: OrderTransitionInput,
    transition: WorkflowTransition,
  ): Promise<void> {
    const required = transition.permission;
    if (
      !required ||
      !input.actorUserId ||
      required === input.endpointPermission ||
      transition.trigger !== 'MANUAL'
    ) {
      return;
    }
    if (
      !(await this.hasPermission(
        input.organizationId,
        input.actorUserId,
        required,
      ))
    ) {
      throw new ForbiddenException(
        `No tienes permiso para "${actionVerb(transition)}" (${required}).`,
      );
    }
  }
}
