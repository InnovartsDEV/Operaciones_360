import {
    MODULE_ENABLED_CHECK,
    WORKFLOW_CODE_PATTERN,
    hasRecipients,
    type WorkflowCatalog,
    type WorkflowCondition,
    type WorkflowDefinition,
    type WorkflowParams,
    type WorkflowTransition,
} from './definition';

export type WorkflowIssue = {
    readonly code: string;
    readonly message: string;
};

function checkParams(
    catalog: WorkflowCatalog,
    check: string | undefined,
    params: WorkflowParams | undefined,
    where: string,
    issues: WorkflowIssue[],
): void {
    if (!check) return;
    if (check === MODULE_ENABLED_CHECK) {
        const module = params?.module;
        if (typeof module !== 'string' || !catalog.modules.includes(module)) {
            issues.push({ code: 'unknown-module', message: `${where}: el servicio "${String(module)}" no existe` });
        }
        return;
    }
    const spec = catalog.checks[check];
    if (!spec) {
        issues.push({ code: 'unknown-check', message: `${where}: la comprobación "${check}" no está en el catálogo` });
        return;
    }
    const allowed = new Set(spec.params ?? []);
    for (const key of Object.keys(params ?? {})) {
        if (!allowed.has(key)) {
            issues.push({ code: 'unknown-param', message: `${where}: "${check}" no acepta el parámetro "${key}"` });
        }
    }
}

function describe(transition: WorkflowTransition): string {
    return `${transition.from ?? '(entrada)'} --${transition.action}/${transition.priority}--> ${transition.to}`;
}

function hasCycle(nodes: readonly string[], edges: ReadonlyMap<string, readonly string[]>): boolean {
    const state = new Map<string, 'visiting' | 'done'>();
    const visit = (node: string): boolean => {
        const current = state.get(node);
        if (current === 'visiting') return true;
        if (current === 'done') return false;
        state.set(node, 'visiting');
        for (const next of edges.get(node) ?? []) if (visit(next)) return true;
        state.set(node, 'done');
        return false;
    };
    return nodes.some((node) => visit(node));
}

function edgesOf(transitions: readonly WorkflowTransition[]): Map<string, string[]> {
    const edges = new Map<string, string[]>();
    for (const transition of transitions) {
        if (transition.from === null) continue;
        edges.set(transition.from, [...(edges.get(transition.from) ?? []), transition.to]);
    }
    return edges;
}

export function validateWorkflow(definition: WorkflowDefinition, catalog: WorkflowCatalog): WorkflowIssue[] {
    const issues: WorkflowIssue[] = [];
    const codes = definition.states.map((state) => state.code);
    const known = new Set(codes);

    for (const code of codes) {
        if (!WORKFLOW_CODE_PATTERN.test(code)) {
            issues.push({ code: 'invalid-code', message: `Código de etapa inválido: "${code}"` });
        }
    }
    if (known.size !== codes.length) {
        issues.push({ code: 'duplicate-state', message: 'Hay etapas con el mismo código' });
    }

    const initials = definition.states.filter((state) => state.isInitial);
    const entries = definition.transitions.filter((transition) => transition.from === null);
    if (initials.length > 1) {
        issues.push({ code: 'many-initials', message: 'Solo puede haber una etapa inicial' });
    }
    if (initials.length === 0 && entries.length === 0) {
        issues.push({ code: 'no-entry', message: 'El flujo necesita una etapa inicial o reglas de entrada' });
    }
    const finals = definition.states.filter((state) => state.isFinal);
    if (finals.length === 0) {
        issues.push({ code: 'no-final', message: 'El flujo necesita al menos una etapa final' });
    }

    for (const state of definition.states) {
        const requirementCodes = (state.requirements ?? []).map((requirement) => requirement.code);
        if (new Set(requirementCodes).size !== requirementCodes.length) {
            issues.push({ code: 'duplicate-requirement', message: `${state.code}: requisitos con el mismo código` });
        }
        for (const requirement of state.requirements ?? []) {
            const where = `${state.code}.${requirement.code}`;
            if (!WORKFLOW_CODE_PATTERN.test(requirement.code)) {
                issues.push({ code: 'invalid-code', message: `Código de requisito inválido: "${where}"` });
            }
            if (requirement.kind === 'AUTO') {
                if (!requirement.check) {
                    issues.push({ code: 'auto-without-check', message: `${where}: un requisito AUTO necesita comprobación` });
                }
                checkParams(catalog, requirement.check, requirement.params, where, issues);
            } else if (!requirement.permission || requirement.check) {
                issues.push({
                    code: 'manual-shape',
                    message: `${where}: un requisito MANUAL necesita permiso y no lleva comprobación`,
                });
            }
        }
    }

    const keys = new Set<string>();
    for (const transition of definition.transitions) {
        const where = describe(transition);
        const key = `${transition.from ?? ''}|${transition.action}|${transition.priority}`;
        if (keys.has(key)) issues.push({ code: 'ambiguous', message: `${where}: prioridad repetida` });
        keys.add(key);

        if (transition.from !== null && !known.has(transition.from)) {
            issues.push({ code: 'unknown-state', message: `${where}: la etapa de origen no existe` });
        }
        if (!known.has(transition.to)) {
            issues.push({ code: 'unknown-state', message: `${where}: la etapa de destino no existe` });
        }
        if (transition.from === null && transition.trigger !== 'SYSTEM') {
            issues.push({ code: 'entry-trigger', message: `${where}: las reglas de entrada son del sistema` });
        }
        if (transition.from !== null && finals.some((state) => state.code === transition.from)) {
            issues.push({ code: 'leaves-final', message: `${where}: de una etapa final no se sale` });
        }

        const action = catalog.actions[transition.action];
        if (action) {
            if (!action.triggers.includes(transition.trigger)) {
                issues.push({
                    code: 'action-trigger',
                    message: `${where}: la acción no admite el disparador ${transition.trigger}`,
                });
            }
        } else if (!WORKFLOW_CODE_PATTERN.test(transition.action) || transition.trigger !== 'MANUAL') {
            issues.push({
                code: 'custom-action',
                message: `${where}: una acción propia debe tener código válido y ser manual`,
            });
        }

        const origin = definition.states.find((state) => state.code === transition.from);
        for (const code of transition.requires ?? []) {
            if (!origin?.requirements?.some((requirement) => requirement.code === code)) {
                issues.push({ code: 'unknown-requirement', message: `${where}: exige "${code}", que no es de la etapa de origen` });
            }
        }
        (transition.when ?? []).forEach((condition: WorkflowCondition) =>
            checkParams(catalog, condition.check, condition.params, where, issues),
        );
        const effects = transition.effects ?? [];
        if (effects.length > 0 && (transition.trigger !== 'MANUAL' || transition.from === null || action?.dedicated)) {
            issues.push({
                code: 'effect-not-allowed',
                message: `${where}: solo una salida manual que no tiene pantalla propia puede mandar correo`,
            });
        }
        effects.forEach((effect) => {
            if (!hasRecipients(effect.to)) {
                issues.push({ code: 'effect-no-recipients', message: `${where}: el correo no tiene a quién enviarse` });
            }
            if (!effect.subject.trim() || !effect.body.trim()) {
                issues.push({ code: 'effect-empty', message: `${where}: el correo necesita asunto y texto` });
            }
        });
    }

    const starts = new Set<string>([
        ...initials.map((state) => state.code),
        ...entries.map((transition) => transition.to),
    ]);
    const edges = edgesOf(definition.transitions);
    const reached = new Set<string>();
    const queue = [...starts];
    while (queue.length > 0) {
        const node = queue.shift() as string;
        if (reached.has(node)) continue;
        reached.add(node);
        queue.push(...(edges.get(node) ?? []));
    }
    for (const state of definition.states) {
        if (!reached.has(state.code) && !state.isInitial) {
            const legacy = definition.transitions.some((transition) => transition.from === state.code);
            if (!legacy) {
                issues.push({ code: 'unreachable', message: `${state.code}: no se llega desde la entrada y no tiene salidas` });
            }
        }
    }

    const reverse = new Map<string, string[]>();
    for (const [from, targets] of edges) {
        for (const to of targets) reverse.set(to, [...(reverse.get(to) ?? []), from]);
    }
    const canFinish = new Set<string>();
    const back = finals.map((state) => state.code);
    while (back.length > 0) {
        const node = back.shift() as string;
        if (canFinish.has(node)) continue;
        canFinish.add(node);
        back.push(...(reverse.get(node) ?? []));
    }
    for (const state of definition.states) {
        if (!canFinish.has(state.code)) {
            issues.push({ code: 'dead-end', message: `${state.code}: desde aquí no se llega a una etapa final` });
        }
    }

    const systemEdges = edgesOf(definition.transitions.filter((transition) => transition.trigger === 'SYSTEM'));
    if (hasCycle(codes, systemEdges)) {
        issues.push({ code: 'system-cycle', message: 'Hay un ciclo de transiciones automáticas' });
    }
    const unmarked = edgesOf(definition.transitions.filter((transition) => !transition.allowsLoop));
    if (hasCycle(codes, unmarked)) {
        issues.push({ code: 'unmarked-cycle', message: 'Hay un ciclo sin ninguna salida marcada como "permite volver"' });
    }

    return issues;
}
