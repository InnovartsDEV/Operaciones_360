import {
    MODULE_ENABLED_CHECK,
    type WorkflowCondition,
    type WorkflowDefinition,
    type WorkflowRequirement,
    type WorkflowState,
    type WorkflowTransition,
    type WorkflowTrigger,
} from './definition';

export type WorkflowContext = {
    readonly checks: Readonly<Record<string, boolean>>;
    readonly modules: ReadonlySet<string>;
    readonly manualDone?: ReadonlySet<string>;
};

export class WorkflowCheckMissingError extends Error {
    constructor(readonly check: string) {
        super(`Falta el valor de la comprobación "${check}" para evaluar el flujo`);
        this.name = 'WorkflowCheckMissingError';
    }
}

export type WorkflowResolution =
    | { readonly status: 'unavailable' }
    | { readonly status: 'blocked'; readonly transition: WorkflowTransition; readonly missing: readonly string[] }
    | { readonly status: 'ok'; readonly transition: WorkflowTransition };

export type AvailableWorkflowAction = {
    readonly action: string;
    readonly transition: WorkflowTransition;
    readonly missing: readonly string[];
};

function checkValue(ctx: WorkflowContext, check: string): boolean {
    const value = ctx.checks[check];
    if (value === undefined) throw new WorkflowCheckMissingError(check);
    return value;
}

export function evaluateCondition(condition: WorkflowCondition, ctx: WorkflowContext): boolean {
    const base =
        condition.check === MODULE_ENABLED_CHECK
            ? ctx.modules.has(String(condition.params?.module ?? ''))
            : checkValue(ctx, condition.check);
    return condition.negate ? !base : base;
}

export function isRequirementMet(requirement: WorkflowRequirement, ctx: WorkflowContext): boolean {
    if (requirement.kind === 'MANUAL') return ctx.manualDone?.has(requirement.code) ?? false;
    return checkValue(ctx, requirement.check ?? '');
}

export function findState(definition: WorkflowDefinition, code: string): WorkflowState | undefined {
    return definition.states.find((state) => state.code === code);
}

function candidates(definition: WorkflowDefinition, from: string | null, action: string): WorkflowTransition[] {
    return definition.transitions
        .filter((transition) => transition.from === from && transition.action === action)
        .sort((a, b) => a.priority - b.priority);
}

function missingRequirements(
    definition: WorkflowDefinition,
    transition: WorkflowTransition,
    ctx: WorkflowContext,
): string[] {
    const requires = transition.requires ?? [];
    if (requires.length === 0 || transition.from === null) return [];
    const state = findState(definition, transition.from);
    return requires.filter((code) => {
        const requirement = state?.requirements?.find((candidate) => candidate.code === code);
        return !requirement || !isRequirementMet(requirement, ctx);
    });
}

export function resolveTransition(
    definition: WorkflowDefinition,
    from: string | null,
    action: string,
    ctx: WorkflowContext,
): WorkflowResolution {
    const chosen = candidates(definition, from, action).find((transition) =>
        (transition.when ?? []).every((condition) => evaluateCondition(condition, ctx)),
    );
    if (!chosen) return { status: 'unavailable' };
    const missing = missingRequirements(definition, chosen, ctx);
    return missing.length > 0 ? { status: 'blocked', transition: chosen, missing } : { status: 'ok', transition: chosen };
}

export function availableActions(
    definition: WorkflowDefinition,
    from: string | null,
    ctx: WorkflowContext,
    triggers?: readonly WorkflowTrigger[],
): AvailableWorkflowAction[] {
    const actions = [
        ...new Set(
            definition.transitions
                .filter((transition) => transition.from === from && (!triggers || triggers.includes(transition.trigger)))
                .map((transition) => transition.action),
        ),
    ];
    return actions.flatMap((action) => {
        const resolution = resolveTransition(definition, from, action, ctx);
        if (resolution.status === 'unavailable') return [];
        if (triggers && !triggers.includes(resolution.transition.trigger)) return [];
        return [
            {
                action,
                transition: resolution.transition,
                missing: resolution.status === 'blocked' ? resolution.missing : [],
            },
        ];
    });
}
