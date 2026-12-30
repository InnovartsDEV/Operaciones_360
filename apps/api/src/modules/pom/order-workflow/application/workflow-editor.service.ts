import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  ORDER_WORKFLOW_ACTIONS,
  ORDER_WORKFLOW_CATALOG,
  ORDER_WORKFLOW_CHECKS,
  ORDER_WORKFLOW_TEMPLATES,
  ORGANIZATION_MODULES,
  customStatement,
  validateWorkflow,
  workflowLayoutSchema,
  type CreateWorkflowDraft,
  type OrderWorkflowAction,
  type SaveWorkflowDraft,
  type WorkflowDefinition,
  type WorkflowEditorCatalog,
  type WorkflowLayout,
  type WorkflowSummary,
  type WorkflowValidationResult,
  type WorkflowVersionDetail,
} from '@repo/shared';
import { PrismaService } from '../../../platform/prisma/prisma.service';
import { WorkflowDefinitionReader } from '../infrastructure/workflow-definition.reader';
import {
  clearWorkflowDefinition,
  writeWorkflowDefinition,
} from '../infrastructure/order-workflow-provisioning';
import { OrderTransitions } from './order-transitions.service';
import { BUILT_IN_ROLE_NAMES } from '../../../../lib/role-permissions';
import { getEnabledModules } from '../../../../lib/organization-modules';

export type WorkflowActor = {
  readonly userId: string;
  readonly globalRole: string | null | undefined;
};

const CLOSED_CATEGORIES = ['COMPLETED', 'CANCELLED'] as const;

function codeActions(definition: WorkflowDefinition): Set<string> {
  return new Set(
    definition.transitions
      .filter((transition) => {
        const spec =
          ORDER_WORKFLOW_ACTIONS[transition.action as OrderWorkflowAction];
        return spec?.dedicated || transition.trigger !== 'MANUAL';
      })
      .map((transition) => transition.action),
  );
}

type CodeActionContext = {
  readonly modules: ReadonlySet<string>;
  readonly siesaEnabled: boolean;
};

const CODE_ACTION_MODULE: Record<string, string> = {
  QUOTE_SEND: 'QUOTES',
  CLIENT_ACCEPT: 'QUOTES',
  CLIENT_REJECT: 'QUOTES',
  CREDIT_APPROVE: 'CREDIT_CHECK',
};

function codeActionApplies(
  action: string,
  draft: WorkflowDefinition,
  context: CodeActionContext | undefined,
): boolean {
  if (!context) return true;
  if (action === 'ERP_CLIENT_CREATED') return context.siesaEnabled;
  const module = CODE_ACTION_MODULE[action];
  if (module) return context.modules.has(module);
  if (action === 'START_EXECUTION') {
    return draft.states.some(
      (state) =>
        state.category === 'SCHEDULED' || state.category === 'IN_PROGRESS',
    );
  }
  return true;
}

export function missingCodeActions(
  published: WorkflowDefinition | null,
  draft: WorkflowDefinition,
  context?: CodeActionContext,
): string[] {
  if (!published) return [];
  const present = new Set(draft.transitions.map((t) => t.action));
  return [...codeActions(published)].filter(
    (action) =>
      !present.has(action) && codeActionApplies(action, draft, context),
  );
}

@Injectable()
export class WorkflowEditor {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reader: WorkflowDefinitionReader,
    private readonly transitions: OrderTransitions,
  ) {}

  async roles(organizationId: string): Promise<string[]> {
    const custom = await this.prisma.organizationRole.findMany({
      where: { organizationId, active: true },
      select: { role: true },
    });
    return [
      ...new Set([...BUILT_IN_ROLE_NAMES, ...custom.map((row) => row.role)]),
    ];
  }

  catalog(roles: readonly string[] = []): WorkflowEditorCatalog {
    return {
      roles,
      actions: Object.entries(ORDER_WORKFLOW_ACTIONS).map(([code, spec]) => ({
        code,
        label: spec.label,
        triggers: spec.triggers,
        dedicated: spec.dedicated,
      })),
      checks: Object.entries(ORDER_WORKFLOW_CHECKS).map(([key, spec]) => ({
        key,
        label: spec.label,
      })),
      modules: ORGANIZATION_MODULES,
      permissions: Object.entries(customStatement).flatMap(
        ([resource, actions]) =>
          (actions as readonly string[]).map(
            (action) => `${resource}:${action}`,
          ),
      ),
      templates: ORDER_WORKFLOW_TEMPLATES.map((template) => ({
        code: template.code,
        name: template.definition.name,
        version: template.version,
      })),
    };
  }

  async assertCan(
    organizationId: string,
    actor: WorkflowActor,
    action: 'read' | 'update' | 'publish',
  ): Promise<void> {
    if (actor.globalRole?.split(',').includes('superadmin')) return;
    if (
      await this.transitions.hasPermission(
        organizationId,
        actor.userId,
        `workflow:${action}`,
      )
    ) {
      return;
    }
    throw new ForbiddenException(
      action === 'publish'
        ? 'No tienes permiso para publicar flujos.'
        : action === 'update'
          ? 'No tienes permiso para editar flujos.'
          : 'No tienes permiso para ver los flujos.',
    );
  }

  private async openOrdersByVersion(
    organizationId: string,
    versionIds: string[],
  ): Promise<Map<string, Map<string, number>>> {
    const rows = await this.prisma.order.groupBy({
      by: ['workflowVersionId', 'status'],
      where: {
        organizationId,
        deletedAt: null,
        workflowVersionId: { in: versionIds },
        workflowState: { category: { notIn: [...CLOSED_CATEGORIES] } },
      },
      _count: { _all: true },
    });
    const result = new Map<string, Map<string, number>>();
    for (const row of rows) {
      const byState = result.get(row.workflowVersionId) ?? new Map();
      byState.set(row.status, row._count._all);
      result.set(row.workflowVersionId, byState);
    }
    return result;
  }

  async list(organizationId: string): Promise<WorkflowSummary[]> {
    const workflows = await this.prisma.workflow.findMany({
      where: { organizationId, entityType: 'ORDER' },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
      include: { versions: { orderBy: { version: 'desc' } } },
    });
    const counts = await this.openOrdersByVersion(
      organizationId,
      workflows.flatMap((workflow) => workflow.versions.map((v) => v.id)),
    );
    const total = (id: string) =>
      [...(counts.get(id)?.values() ?? [])].reduce((sum, n) => sum + n, 0);
    return workflows.map((workflow) => ({
      id: workflow.id,
      code: workflow.code,
      name: workflow.name,
      isDefault: workflow.isDefault,
      versions: workflow.versions.map((version) => ({
        id: version.id,
        version: version.version,
        status: version.status,
        publishedAt: version.publishedAt?.toISOString() ?? null,
        updatedAt: version.updatedAt.toISOString(),
        openOrders: total(version.id),
      })),
    }));
  }

  private async requireVersion(organizationId: string, versionId: string) {
    const version = await this.prisma.workflowVersion.findFirst({
      where: { id: versionId, organizationId },
    });
    if (!version)
      throw new NotFoundException('Versión de flujo no encontrada.');
    return version;
  }

  async detail(
    organizationId: string,
    versionId: string,
  ): Promise<WorkflowVersionDetail> {
    const version = await this.requireVersion(organizationId, versionId);
    const definition = await this.reader.forVersion(organizationId, versionId);
    const counts =
      (await this.openOrdersByVersion(organizationId, [versionId])).get(
        versionId,
      ) ?? new Map<string, number>();
    const layout = workflowLayoutSchema.safeParse(version.layout);
    return {
      id: version.id,
      workflowId: version.workflowId,
      version: version.version,
      status: version.status,
      publishedAt: version.publishedAt?.toISOString() ?? null,
      updatedAt: version.updatedAt.toISOString(),
      openOrders: [...counts.values()].reduce((sum, n) => sum + n, 0),
      definition,
      layout: layout.success ? layout.data : null,
      ordersByState: Object.fromEntries(counts),
    };
  }

  private async publishedVersion(organizationId: string, workflowId: string) {
    return this.prisma.workflowVersion.findFirst({
      where: { organizationId, workflowId, status: 'PUBLISHED' },
    });
  }

  async createDraft(
    organizationId: string,
    workflowId: string,
    dto: CreateWorkflowDraft,
    actor: WorkflowActor,
  ): Promise<WorkflowVersionDetail> {
    await this.assertCan(organizationId, actor, 'update');
    const workflow = await this.prisma.workflow.findFirst({
      where: { id: workflowId, organizationId },
      include: { versions: { select: { version: true, status: true } } },
    });
    if (!workflow) throw new NotFoundException('Flujo no encontrado.');
    if (workflow.versions.some((version) => version.status === 'DRAFT')) {
      throw new ConflictException(
        'Este flujo ya tiene un borrador. Ábrelo o descártalo primero.',
      );
    }
    let definition: WorkflowDefinition;
    let layout: WorkflowLayout | null = null;
    if (dto.from === 'TEMPLATE') {
      const template = ORDER_WORKFLOW_TEMPLATES.find(
        (candidate) => candidate.code === (dto.templateCode ?? workflow.code),
      );
      if (!template) throw new BadRequestException('Plantilla no encontrada.');
      definition = template.definition;
    } else {
      const published = await this.publishedVersion(organizationId, workflowId);
      if (!published) {
        throw new BadRequestException('El flujo no tiene versión publicada.');
      }
      definition = await this.reader.forVersion(organizationId, published.id);
      const saved = workflowLayoutSchema.safeParse(published.layout);
      layout = saved.success ? saved.data : null;
    }
    const next =
      Math.max(0, ...workflow.versions.map((version) => version.version)) + 1;
    const versionId = await this.prisma.$transaction(async (tx) => {
      const created = await tx.workflowVersion.create({
        data: {
          organizationId,
          workflowId,
          version: next,
          layout: layout ?? Prisma.JsonNull,
        },
        select: { id: true },
      });
      await writeWorkflowDefinition(tx, organizationId, created.id, {
        ...definition,
        code: workflow.code,
        name: workflow.name,
      });
      return created.id;
    });
    return this.detail(organizationId, versionId);
  }

  private async requireDraft(organizationId: string, versionId: string) {
    const version = await this.requireVersion(organizationId, versionId);
    if (version.status !== 'DRAFT') {
      throw new ConflictException(
        'Solo se edita un borrador; las versiones publicadas no cambian.',
      );
    }
    return version;
  }

  async saveDraft(
    organizationId: string,
    versionId: string,
    dto: SaveWorkflowDraft,
    actor: WorkflowActor,
  ): Promise<WorkflowVersionDetail> {
    await this.assertCan(organizationId, actor, 'update');
    const version = await this.requireDraft(organizationId, versionId);
    const workflow = await this.prisma.workflow.findFirstOrThrow({
      where: { id: version.workflowId, organizationId },
    });
    const definition: WorkflowDefinition = {
      ...dto.definition,
      code: workflow.code,
      name: workflow.name,
    };
    const shape = this.shapeIssues(definition);
    if (shape.length > 0) {
      throw new UnprocessableEntityException(shape.join(' '));
    }
    await this.prisma.$transaction(async (tx) => {
      await clearWorkflowDefinition(tx, organizationId, versionId);
      await writeWorkflowDefinition(tx, organizationId, versionId, definition);
      await tx.workflowVersion.update({
        where: { id: versionId, organizationId },
        data: { layout: dto.layout ?? Prisma.JsonNull },
      });
    });
    return this.detail(organizationId, versionId);
  }

  private shapeIssues(definition: WorkflowDefinition): string[] {
    const issues: string[] = [];
    const codes = new Set(definition.states.map((state) => state.code));
    if (codes.size !== definition.states.length) {
      issues.push('Hay etapas con el mismo código.');
    }
    for (const state of definition.states) {
      const requirementCodes = (state.requirements ?? []).map((r) => r.code);
      if (new Set(requirementCodes).size !== requirementCodes.length) {
        issues.push(
          `La etapa ${state.code} tiene requisitos con el mismo código.`,
        );
      }
    }
    const keys = new Set<string>();
    for (const transition of definition.transitions) {
      const key = `${transition.from ?? ''}|${transition.action}|${transition.priority}`;
      if (keys.has(key)) {
        issues.push(
          `La acción ${transition.action} desde ${transition.from ?? 'la entrada'} repite la prioridad ${transition.priority}.`,
        );
      }
      keys.add(key);
      if (
        (transition.from !== null && !codes.has(transition.from)) ||
        !codes.has(transition.to)
      ) {
        issues.push(
          `La salida ${transition.action} une etapas que no existen.`,
        );
      }
      const origin = definition.states.find((s) => s.code === transition.from);
      for (const code of transition.requires ?? []) {
        if (!origin?.requirements?.some((r) => r.code === code)) {
          issues.push(
            `La salida ${transition.action} exige ${code}, que no es de su etapa de origen.`,
          );
        }
      }
    }
    return issues;
  }

  async validate(
    organizationId: string,
    versionId: string,
  ): Promise<WorkflowValidationResult> {
    const version = await this.requireVersion(organizationId, versionId);
    const definition = await this.reader.forVersion(organizationId, versionId);
    const published = await this.publishedVersion(
      organizationId,
      version.workflowId,
    );
    const publishedDefinition =
      published && published.id !== versionId
        ? await this.reader.forVersion(organizationId, published.id)
        : null;
    const [modules, siesa] = await Promise.all([
      getEnabledModules(this.prisma, organizationId),
      this.prisma.organizationIntegration.findUnique({
        where: {
          organizationId_provider: { organizationId, provider: 'SIESA' },
        },
        select: { enabled: true },
      }),
    ]);
    const issues = [
      ...validateWorkflow(definition, ORDER_WORKFLOW_CATALOG),
      ...missingCodeActions(publishedDefinition, definition, {
        modules,
        siesaEnabled: siesa?.enabled ?? false,
      }).map((action) => ({
        code: 'missing-code-action',
        message: `Falta la acción "${
          ORDER_WORKFLOW_ACTIONS[action as OrderWorkflowAction]?.label ?? action
        }", que el sistema dispara y la versión publicada tiene`,
      })),
    ];
    return { valid: issues.length === 0, issues };
  }

  async discardDraft(
    organizationId: string,
    versionId: string,
    actor: WorkflowActor,
  ): Promise<void> {
    await this.assertCan(organizationId, actor, 'update');
    await this.requireDraft(organizationId, versionId);
    await this.prisma.$transaction(async (tx) => {
      await clearWorkflowDefinition(tx, organizationId, versionId);
      await tx.workflowVersion.delete({
        where: { id: versionId, organizationId },
      });
    });
  }

  async publish(
    organizationId: string,
    versionId: string,
    actor: WorkflowActor,
  ): Promise<WorkflowVersionDetail> {
    await this.assertCan(organizationId, actor, 'publish');
    const version = await this.requireDraft(organizationId, versionId);
    const result = await this.validate(organizationId, versionId);
    if (!result.valid) {
      throw new UnprocessableEntityException(
        `No se puede publicar: ${result.issues
          .map((issue) => issue.message)
          .join('; ')}.`,
      );
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.workflowVersion.updateMany({
        where: {
          organizationId,
          workflowId: version.workflowId,
          status: 'PUBLISHED',
        },
        data: { status: 'ARCHIVED' },
      });
      await tx.workflowVersion.update({
        where: { id: versionId, organizationId },
        data: {
          status: 'PUBLISHED',
          publishedAt: new Date(),
          publishedByUserId: actor.userId,
        },
      });
    });
    return this.detail(organizationId, versionId);
  }
}
