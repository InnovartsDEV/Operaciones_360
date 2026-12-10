import {
  ORDER_WORKFLOW_ACTIONS,
  WorkflowCheckMissingError,
  resolveTransition,
  type OrderWorkflowAction,
  type WorkflowContext,
  type WorkflowDefinition,
  type WorkflowTransition,
} from '@repo/shared';

export type ShadowInput = {
  readonly from: string | null;
  readonly to: string;
  readonly action?: OrderWorkflowAction;
};

export type ShadowVerdict =
  | { readonly kind: 'match'; readonly transition: WorkflowTransition }
  | { readonly kind: 'no-exit'; readonly action: string }
  | {
      readonly kind: 'other-target';
      readonly transition: WorkflowTransition;
    }
  | {
      readonly kind: 'blocked';
      readonly transition: WorkflowTransition;
      readonly missing: readonly string[];
    }
  | { readonly kind: 'missing-check'; readonly check: string };

const isDedicated = (action: string): boolean =>
  ORDER_WORKFLOW_ACTIONS[action as OrderWorkflowAction]?.dedicated ?? false;

function judgeManualTarget(
  definition: WorkflowDefinition,
  input: ShadowInput,
  ctx: WorkflowContext,
): ShadowVerdict {
  const actions = [
    ...new Set(
      definition.transitions
        .filter(
          (transition) =>
            transition.from === input.from &&
            transition.trigger === 'MANUAL' &&
            !isDedicated(transition.action),
        )
        .map((transition) => transition.action),
    ),
  ];
  for (const action of actions) {
    const resolution = resolveTransition(definition, input.from, action, ctx);
    if (
      resolution.status === 'unavailable' ||
      resolution.transition.to !== input.to
    ) {
      continue;
    }
    if (resolution.status === 'blocked') {
      return {
        kind: 'blocked',
        transition: resolution.transition,
        missing: resolution.missing,
      };
    }
    return { kind: 'match', transition: resolution.transition };
  }
  return { kind: 'no-exit', action: `manual → ${input.to}` };
}

export function judgeShadow(
  definition: WorkflowDefinition,
  input: ShadowInput,
  ctx: WorkflowContext,
): ShadowVerdict {
  try {
    if (!input.action) return judgeManualTarget(definition, input, ctx);
    const resolution = resolveTransition(
      definition,
      input.from,
      input.action,
      ctx,
    );
    if (resolution.status === 'unavailable') {
      return { kind: 'no-exit', action: input.action };
    }
    if (resolution.transition.to !== input.to) {
      return { kind: 'other-target', transition: resolution.transition };
    }
    if (resolution.status === 'blocked') {
      return {
        kind: 'blocked',
        transition: resolution.transition,
        missing: resolution.missing,
      };
    }
    return { kind: 'match', transition: resolution.transition };
  } catch (error) {
    if (error instanceof WorkflowCheckMissingError) {
      return { kind: 'missing-check', check: error.check };
    }
    throw error;
  }
}
