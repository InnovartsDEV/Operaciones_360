import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../platform/prisma/prisma.service';
import { OrderTransitions } from './order-transitions.service';
import {
  activeRequirementChecks,
  currentStageEntryId,
} from '../infrastructure/order-requirement-checks';

export type OrderStage = {
  readonly id: string;
  readonly organizationId: string;
  readonly workflowVersionId: string;
  readonly status: string;
};

@Injectable()
export class OrderRequirements {
  constructor(
    private readonly prisma: PrismaService,
    private readonly transitions: OrderTransitions,
  ) {}

  async mark(
    order: OrderStage,
    code: string,
    actorUserId: string,
    note: string | null,
  ): Promise<void> {
    const requirement = await this.manualRequirement(order, code);
    await this.assertCanMark(order, requirement, actorUserId);
    const entryId = await this.stageEntry(order);
    const active = await activeRequirementChecks(
      this.prisma,
      order.id,
      entryId,
    );
    if (active.has(requirement.code)) return;
    try {
      await this.prisma.orderRequirementCheck.create({
        data: {
          organizationId: order.organizationId,
          orderId: order.id,
          workflowVersionId: order.workflowVersionId,
          requirementId: requirement.id,
          stageEntryChangeId: entryId,
          checkedByUserId: actorUserId,
          note,
        },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        return;
      }
      throw error;
    }
  }

  async unmark(
    order: OrderStage,
    code: string,
    actorUserId: string,
  ): Promise<void> {
    const requirement = await this.manualRequirement(order, code);
    await this.assertCanMark(order, requirement, actorUserId);
    const entryId = await this.stageEntry(order);
    const active = (
      await activeRequirementChecks(this.prisma, order.id, entryId)
    ).get(requirement.code);
    if (!active) {
      throw new NotFoundException(
        `El requisito "${requirement.label}" no está marcado en esta etapa.`,
      );
    }
    await this.prisma.orderRequirementCheck.update({
      where: { id: active.id, organizationId: order.organizationId },
      data: { revokedAt: new Date(), revokedByUserId: actorUserId },
    });
  }

  private async manualRequirement(order: OrderStage, code: string) {
    const requirement = await this.prisma.workflowStateRequirement.findFirst({
      where: {
        organizationId: order.organizationId,
        versionId: order.workflowVersionId,
        stateCode: order.status,
        code,
      },
      select: {
        id: true,
        code: true,
        kind: true,
        label: true,
        permission: true,
      },
    });
    if (!requirement) {
      throw new NotFoundException(
        `La etapa actual de la solicitud no tiene el requisito ${code}.`,
      );
    }
    if (requirement.kind !== 'MANUAL') {
      throw new BadRequestException(
        `El requisito "${requirement.label}" lo calcula el sistema; no se marca a mano.`,
      );
    }
    return requirement;
  }

  private async assertCanMark(
    order: OrderStage,
    requirement: { label: string; permission: string | null },
    actorUserId: string,
  ): Promise<void> {
    if (
      requirement.permission &&
      !(await this.transitions.hasPermission(
        order.organizationId,
        actorUserId,
        requirement.permission,
      ))
    ) {
      throw new ForbiddenException(
        `No tienes permiso para marcar "${requirement.label}" (${requirement.permission}).`,
      );
    }
  }

  private async stageEntry(order: OrderStage): Promise<string> {
    const entryId = await currentStageEntryId(
      this.prisma,
      order.id,
      order.status,
    );
    if (!entryId) {
      throw new ConflictException(
        'La solicitud no tiene registrada su entrada a la etapa actual.',
      );
    }
    return entryId;
  }
}
