import {
  renderWorkflowHtml,
  renderWorkflowText,
  type WorkflowDefinition,
  type WorkflowEmailRecipients,
  type WorkflowEmailVariable,
} from '@repo/shared';

export type EffectPeople = {
  readonly clientEmail: string | null;
  readonly assigneeEmail: string | null;
  readonly membersByRole: ReadonlyArray<{
    readonly email: string;
    readonly roles: readonly string[];
  }>;
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function memberRoles(role: string): string[] {
  return role
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);
}

export function effectRecipients(
  to: WorkflowEmailRecipients,
  people: EffectPeople,
): string[] {
  const found: string[] = [];
  if (to.client && people.clientEmail) found.push(people.clientEmail);
  if (to.assignee && people.assigneeEmail) found.push(people.assigneeEmail);
  const roles = new Set(to.roles ?? []);
  if (roles.size > 0) {
    for (const member of people.membersByRole) {
      if (member.roles.some((role) => roles.has(role)))
        found.push(member.email);
    }
  }
  found.push(...(to.emails ?? []));
  const unique = new Map<string, string>();
  for (const email of found) {
    const clean = email.trim();
    if (EMAIL.test(clean) && !unique.has(clean.toLowerCase())) {
      unique.set(clean.toLowerCase(), clean);
    }
  }
  return [...unique.values()];
}

export type EffectFacts = {
  readonly folio: string;
  readonly clientName: string | null;
  readonly organizationName: string;
  readonly assigneeName: string | null;
  readonly from: string | null;
  readonly to: string;
  readonly action: string | null;
  readonly reason: string | null;
};

export function effectVariables(
  definition: WorkflowDefinition,
  facts: EffectFacts,
): Record<WorkflowEmailVariable, string> {
  const stage = (code: string | null) =>
    code === null
      ? ''
      : (definition.states.find((state) => state.code === code)?.name ?? code);
  const transition = definition.transitions.find(
    (item) =>
      item.from === facts.from &&
      item.action === facts.action &&
      item.to === facts.to,
  );
  return {
    folio: facts.folio,
    cliente: facts.clientName ?? '',
    etapa: stage(facts.to),
    etapa_anterior: stage(facts.from),
    accion: transition?.label ?? facts.action ?? '',
    motivo: facts.reason ?? '',
    responsable: facts.assigneeName ?? '',
    empresa: facts.organizationName,
  };
}

export function renderEffectMail(
  effect: {
    subject: string;
    body: string;
    bodyHtml?: string | null;
    htmlEnabled?: boolean;
  },
  variables: Record<WorkflowEmailVariable, string>,
): { subject: string; body: string; html?: string } {
  const rendered = {
    subject: renderWorkflowText(effect.subject, variables)
      .replace(/\s+/g, ' ')
      .trim(),
    body: renderWorkflowText(effect.body, variables).trim(),
  };
  const html =
    effect.htmlEnabled && effect.bodyHtml?.trim()
      ? renderWorkflowHtml(effect.bodyHtml, variables).trim()
      : '';
  return html ? { ...rendered, html } : rendered;
}
