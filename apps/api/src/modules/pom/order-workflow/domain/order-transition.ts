import {
  ORDER_WORKFLOW_ACTIONS,
  findState,
  isRequirementMet,
  resolveTransition,
  WorkflowCheckMissingError,
  type OrderWorkflowAction,
  type WorkflowContext,
  type WorkflowDefinition,
  type WorkflowEffect,
  type WorkflowState,
  type WorkflowStateCategory,
  type WorkflowTransition,
  type WorkflowTrigger,
} from '@repo/shared';

export type MissingRequirement = {
  readonly code: string;
  readonly label: string;
};

export type OrderTransitionOutcome =
  | {
      readonly kind: 'ok';
      readonly action: string;
      readonly transition: WorkflowTransition;
      readonly target: WorkflowState;
    }
  | {
      readonly kind: 'blocked';
      readonly action: string;
      readonly transition: WorkflowTransition;
      readonly missing: readonly MissingRequirement[];
    }
  | { readonly kind: 'unavailable'; readonly action: string | null };

export const isDedicatedOrderAction = (action: string): boolean =>
  ORDER_WORKFLOW_ACTIONS[action as OrderWorkflowAction]?.dedicated ?? false;

function describeMissing(
  definition: WorkflowDefinition,
  from: string | null,
  codes: readonly string[],
): MissingRequirement[] {
  const state = from === null ? undefined : findState(definition, from);
  return codes.map((code) => ({
    code,
    label:
      state?.requirements?.find((requirement) => requirement.code === code)
        ?.label ?? code,
  }));
}

export function decideOrderTransition(
  definition: WorkflowDefinition,
  from: string | null,
  action: string,
  ctx: WorkflowContext,
): OrderTransitionOutcome {
  const resolution = resolveTransition(definition, from, action, ctx);
  if (resolution.status === 'unavailable') {
    return { kind: 'unavailable', action };
  }
  if (resolution.status === 'blocked') {
    return {
      kind: 'blocked',
      action,
      transition: resolution.transition,
      missing: describeMissing(definition, from, resolution.missing),
    };
  }
  const target = findState(definition, resolution.transition.to);
  if (!target) {
    throw new Error(
      `La salida ${action} lleva a ${resolution.transition.to}, que no es una etapa del flujo`,
    );
  }
  return { kind: 'ok', action, transition: resolution.transition, target };
}

export function manualActionsFrom(
  definition: WorkflowDefinition,
  from: string,
): string[] {
  return [
    ...new Set(
      definition.transitions
        .filter(
          (transition) =>
            transition.from === from &&
            transition.trigger === 'MANUAL' &&
            !isDedicatedOrderAction(transition.action),
        )
        .map((transition) => transition.action),
    ),
  ];
}

export function decideManualTarget(
  definition: WorkflowDefinition,
  from: string,
  to: string,
  ctx: WorkflowContext,
): OrderTransitionOutcome {
  let blocked: OrderTransitionOutcome | null = null;
  for (const action of manualActionsFrom(definition, from)) {
    const outcome = decideOrderTransition(definition, from, action, ctx);
    if (outcome.kind === 'unavailable' || outcome.transition.to !== to) {
      continue;
    }
    if (outcome.kind === 'ok') return outcome;
    blocked ??= outcome;
  }
  return blocked ?? { kind: 'unavailable', action: null };
}

export function requirementsSnapshot(
  definition: WorkflowDefinition,
  from: string | null,
  ctx: WorkflowContext,
): Record<string, boolean | null> {
  const state = from === null ? undefined : findState(definition, from);
  const snapshot: Record<string, boolean | null> = {};
  for (const requirement of state?.requirements ?? []) {
    try {
      snapshot[requirement.code] = isRequirementMet(requirement, ctx);
    } catch (error) {
      if (!(error instanceof WorkflowCheckMissingError)) throw error;
      snapshot[requirement.code] = null;
    }
  }
  return snapshot;
}

export type OrderStatusEffect = {
  readonly cancelProposals:
    | 'RECHAZADA'
    | 'CERRADA'
    | 'PENDIENTE_COTIZACION'
    | null;
  readonly cancelReceivingWindows: boolean;
  readonly schedulingPending: boolean | null;
};

const BACK_TO_QUOTING_ACTIONS = new Set<string>([
  'REVIEW',
  'TO_QUOTE',
  'CREDIT_APPROVE',
  'REQUOTE',
  'BACK_TO_QUOTE',
  'REOPEN',
]);

export function orderStatusEffect(
  category: WorkflowStateCategory,
  action: string,
): OrderStatusEffect {
  if (category === 'CANCELLED') {
    return {
      cancelProposals: 'RECHAZADA',
      cancelReceivingWindows: true,
      schedulingPending: null,
    };
  }
  if (category === 'COMPLETED') {
    return {
      cancelProposals: 'CERRADA',
      cancelReceivingWindows: true,
      schedulingPending: null,
    };
  }
  if (category === 'QUOTING' && BACK_TO_QUOTING_ACTIONS.has(action)) {
    return {
      cancelProposals: 'PENDIENTE_COTIZACION',
      cancelReceivingWindows: false,
      schedulingPending: null,
    };
  }
  if (category === 'SCHEDULED' && action !== 'START_EXECUTION') {
    return {
      cancelProposals: null,
      cancelReceivingWindows: false,
      schedulingPending: true,
    };
  }
  return {
    cancelProposals: null,
    cancelReceivingWindows: false,
    schedulingPending: null,
  };
}

export type OrderTransitionRecord = {
  readonly action: string;
  readonly trigger: WorkflowTrigger;
  readonly requirementsSnapshot: Record<string, boolean | null>;
  readonly effect: OrderStatusEffect;
  readonly effects?: readonly WorkflowEffect[];
};
