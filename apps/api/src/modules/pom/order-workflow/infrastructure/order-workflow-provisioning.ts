import { Prisma, type PrismaClient } from '@prisma/client';
import {
  ORDER_WORKFLOW_CATALOG,
  ORDER_WORKFLOW_CURRENT_TEMPLATE,
  validateWorkflow,
  type WorkflowDefinition,
  type WorkflowTransition,
} from '@repo/shared';

type WorkflowDb = Pick<PrismaClient, '$transaction' | 'workflowVersion'>;

export function assertOrderWorkflowTemplates(): void {
  const issues = validateWorkflow(
    ORDER_WORKFLOW_CURRENT_TEMPLATE.definition,
    ORDER_WORKFLOW_CATALOG,
  );
  if (issues.length > 0) {
    throw new Error(
      `La plantilla de flujo ${ORDER_WORKFLOW_CURRENT_TEMPLATE.code} no es válida: ${issues
        .map((issue) => issue.message)
        .join('; ')}`,
    );
  }
}

async function findDefaultVersion(
  prisma: Pick<PrismaClient, 'workflowVersion'>,
  organizationId: string,
): Promise<string | null> {
  const found = await prisma.workflowVersion.findFirst({
    where: {
      organizationId,
      status: 'PUBLISHED',
      workflow: { organizationId, entityType: 'ORDER', isDefault: true },
    },
    select: { id: true },
  });
  return found?.id ?? null;
}

const exitKey = (transition: {
  from?: string | null;
  fromCode?: string | null;
  action: string;
  priority: number;
}) =>
  `${transition.from ?? transition.fromCode ?? ''}|${transition.action}|${transition.priority}`;

export async function writeWorkflowDefinition(
  tx: Prisma.TransactionClient,
  organizationId: string,
  versionId: string,
  definition: WorkflowDefinition,
): Promise<void> {
  await tx.workflowState.createMany({
    data: definition.states.map((state, position) => ({
      organizationId,
      versionId,
      code: state.code,
      name: state.name,
      clientName: state.clientName ?? null,
      category: state.category,
      color: state.color ?? null,
      position,
      isInitial: state.isInitial ?? false,
      isFinal: state.isFinal ?? false,
      mainPath: state.mainPath ?? null,
    })),
  });

  const requirements = await tx.workflowStateRequirement.createManyAndReturn({
    data: definition.states.flatMap((state) =>
      (state.requirements ?? []).map((requirement, position) => ({
        organizationId,
        versionId,
        stateCode: state.code,
        code: requirement.code,
        kind: requirement.kind,
        checkKey: requirement.check ?? null,
        params: (requirement.params ?? {}) as Prisma.InputJsonValue,
        label: requirement.label,
        permission: requirement.permission ?? null,
        position,
      })),
    ),
    select: { id: true, stateCode: true, code: true },
  });

  const transitions = definition.transitions;
  const created = await tx.workflowTransition.createManyAndReturn({
    data: transitions.map((transition) => ({
      organizationId,
      versionId,
      fromCode: transition.from,
      action: transition.action,
      toCode: transition.to,
      label: transition.label,
      trigger: transition.trigger,
      permission: transition.permission ?? null,
      priority: transition.priority,
      requiresReason: transition.requiresReason ?? false,
      allowsLoop: transition.allowsLoop ?? false,
    })),
    select: { id: true, fromCode: true, action: true, priority: true },
  });
  const transitionId = new Map(created.map((row) => [exitKey(row), row.id]));
  const requirementId = new Map(
    requirements.map((row) => [`${row.stateCode}|${row.code}`, row.id]),
  );
  const idOf = (transition: WorkflowTransition): string => {
    const id = transitionId.get(exitKey(transition));
    if (!id) throw new Error(`Salida sin crear: ${exitKey(transition)}`);
    return id;
  };

  await tx.workflowTransitionRequirement.createMany({
    data: transitions.flatMap((transition) =>
      (transition.requires ?? []).map((code) => {
        const id = requirementId.get(`${transition.from}|${code}`);
        if (!id)
          throw new Error(`Requisito sin crear: ${transition.from}.${code}`);
        return {
          organizationId,
          versionId,
          transitionId: idOf(transition),
          requirementId: id,
        };
      }),
    ),
  });

  await tx.workflowTransitionCondition.createMany({
    data: transitions.flatMap((transition) =>
      (transition.when ?? []).map((condition, position) => ({
        organizationId,
        transitionId: idOf(transition),
        checkKey: condition.check,
        params: (condition.params ?? {}) as Prisma.InputJsonValue,
        negate: condition.negate ?? false,
        position,
      })),
    ),
  });

  await tx.workflowTransitionEffect.createMany({
    data: transitions.flatMap((transition) =>
      (transition.effects ?? []).map((effect, position) => ({
        organizationId,
        transitionId: idOf(transition),
        effectKey: effect.kind,
        params: {
          to: effect.to,
          subject: effect.subject,
          body: effect.body,
          ...(effect.bodyHtml ? { bodyHtml: effect.bodyHtml } : {}),
          ...(effect.htmlEnabled !== undefined
            ? { htmlEnabled: effect.htmlEnabled }
            : {}),
        } as Prisma.InputJsonValue,
        position,
      })),
    ),
  });
}

export async function clearWorkflowDefinition(
  tx: Prisma.TransactionClient,
  organizationId: string,
  versionId: string,
): Promise<void> {
  await tx.workflowTransitionCondition.deleteMany({
    where: { organizationId, transition: { versionId } },
  });
  await tx.workflowTransitionEffect.deleteMany({
    where: { organizationId, transition: { versionId } },
  });
  await tx.workflowTransitionRequirement.deleteMany({
    where: { organizationId, versionId },
  });
  await tx.workflowTransition.deleteMany({
    where: { organizationId, versionId },
  });
  await tx.workflowStateRequirement.deleteMany({
    where: { organizationId, versionId },
  });
  await tx.workflowState.deleteMany({ where: { organizationId, versionId } });
}

async function createFromTemplate(
  tx: Prisma.TransactionClient,
  organizationId: string,
): Promise<string> {
  const template = ORDER_WORKFLOW_CURRENT_TEMPLATE;
  const definition: WorkflowDefinition = template.definition;
  const workflow = await tx.workflow.create({
    data: {
      organizationId,
      entityType: definition.entityType,
      code: definition.code,
      name: definition.name,
      isDefault: true,
      templateCode: template.code,
      templateVersion: template.version,
    },
    select: { id: true },
  });
  const version = await tx.workflowVersion.create({
    data: { organizationId, workflowId: workflow.id, version: 1 },
    select: { id: true },
  });
  const versionId = version.id;
  await writeWorkflowDefinition(tx, organizationId, versionId, definition);

  await tx.workflowVersion.update({
    where: { id: versionId, organizationId },
    data: { status: 'PUBLISHED', publishedAt: new Date() },
  });

  await tx.$executeRaw`
    UPDATE "orders" SET "workflow_version_id" = ${versionId}::uuid
    WHERE "organization_id" = ${organizationId}::uuid AND "workflow_version_id" IS NULL`;

  return versionId;
}

export async function ensureOrderWorkflow(
  prisma: WorkflowDb,
  organizationId: string,
): Promise<string> {
  const existing = await findDefaultVersion(prisma, organizationId);
  if (existing) return existing;
  try {
    return await prisma.$transaction((tx) =>
      createFromTemplate(tx, organizationId),
    );
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      const raced = await findDefaultVersion(prisma, organizationId);
      if (raced) return raced;
    }
    throw error;
  }
}
