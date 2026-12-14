import type { WorkflowDefinition, WorkflowIssue } from '@repo/shared';

export type ShownIssue = WorkflowIssue & { stateCode: string | null };

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function humanizeIssues(issues: readonly WorkflowIssue[], definition: WorkflowDefinition): ShownIssue[] {
    const states = [...definition.states].sort((a, b) => b.code.length - a.code.length);
    const actions = new Map(definition.transitions.map((transition) => [transition.action, transition.label]));
    return issues.map((issue) => {
        let message = issue.message;
        let stateCode: string | null = null;
        for (const state of states) {
            const pattern = new RegExp(`(?<![A-Z0-9_])${escape(state.code)}(?![A-Z0-9_])`, 'g');
            if (pattern.test(message)) {
                stateCode ??= state.code;
                message = message.replace(pattern, `«${state.name}»`);
            }
        }
        for (const [action, label] of actions) {
            const pattern = new RegExp(`(?<![A-Z0-9_])${escape(action)}(?![A-Z0-9_])`, 'g');
            message = message.replace(pattern, `«${label}»`);
        }
        return { ...issue, message, stateCode };
    });
}
