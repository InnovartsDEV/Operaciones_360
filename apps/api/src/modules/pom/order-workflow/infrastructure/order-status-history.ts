import {
  BadRequestException,
  ConflictException,
  InternalServerErrorException,
} from '@nestjs/common';
import { Prisma, type WorkflowTrigger } from '@prisma/client';
import type { WorkflowEffect } from '@repo/shared';

export const ORDER_STATUS_CONFLICT_MESSAGE =
  'La solicitud cambió de estado; recarga e intenta de nuevo.';

export type OrderStatusChangeRecord = {
  readonly organizationId: string;
  readonly orderId: string;
  readonly workflowVersionId: string;
  readonly from: string | null;
  readonly to: string;
  readonly reason: string | null;
  readonly changedByUserId: string | null;
  readonly changedAt: Date;
  readonly action?: string | null;
  readonly trigger?: WorkflowTrigger | null;
  readonly idempotencyKey?: string | null;
  readonly requirementsSnapshot?: Prisma.InputJsonValue | null;
  readonly effects?: readonly WorkflowEffect[];
};

export type LockedOrderStatus = {
  readonly organizationId: string;
  readonly workflowVersionId: string;
  readonly status: string;
  readonly statusChangedAt: Date | null;
};

export async function recordOrderStatusChange(
  tx: Prisma.TransactionClient,
  record: OrderStatusChangeRecord,
): Promise<void> {
  const change = await tx.orderStatusChange.create({
    data: {
      organizationId: record.organizationId,
      orderId: record.orderId,
      workflowVersionId: record.workflowVersionId,
      fromStatus: record.from,
      toStatus: record.to,
      reason: record.reason,
      changedByUserId: record.changedByUserId,
      changedAt: record.changedAt,
      action: record.action ?? null,
      trigger: record.trigger ?? null,
      idempotencyKey: record.idempotencyKey ?? null,
      requirementsSnapshot: record.requirementsSnapshot ?? Prisma.DbNull,
    },
    select: { id: true },
  });
  const effects = record.effects ?? [];
  if (effects.length === 0) return;
  await tx.workflowEffectOutbox.createMany({
    data: effects.map((effect) => ({
      organizationId: record.organizationId,
      orderId: record.orderId,
      statusChangeId: change.id,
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
    })),
  });
}

export async function lockOrderStatus(
  tx: Prisma.TransactionClient,
  orderId: string,
): Promise<LockedOrderStatus> {
  const rows = await tx.$queryRaw<
    {
      organization_id: string;
      workflow_version_id: string;
      status: string;
      status_changed_at: Date | null;
    }[]
  >`
    SELECT "organization_id", "workflow_version_id", "status", "status_changed_at"
    FROM "orders" WHERE "id" = ${orderId}::uuid FOR UPDATE`;
  const row = rows[0];
  if (!row) {
    throw new InternalServerErrorException(
      `La solicitud ${orderId} no existe.`,
    );
  }
  return {
    organizationId: row.organization_id,
    workflowVersionId: row.workflow_version_id,
    status: row.status,
    statusChangedAt: row.status_changed_at,
  };
}

export function assertOrderStatus(
  locked: LockedOrderStatus,
  expected: string | undefined,
): void {
  if (expected !== undefined && locked.status !== expected) {
    throw new ConflictException(ORDER_STATUS_CONFLICT_MESSAGE);
  }
}

export function statusChangeInstant(
  before: Date | null,
  after: Date | null,
): Date {
  return after !== null && after.getTime() !== before?.getTime()
    ? after
    : new Date();
}

export async function defaultOrderWorkflowVersionId(
  tx: Prisma.TransactionClient,
  organizationId: string,
): Promise<string> {
  const found = await tx.workflowVersion.findFirst({
    where: {
      organizationId,
      status: 'PUBLISHED',
      workflow: { organizationId, entityType: 'ORDER', isDefault: true },
    },
    select: { id: true },
  });
  if (!found) {
    throw new InternalServerErrorException(
      'La empresa no tiene un flujo de solicitudes publicado.',
    );
  }
  return found.id;
}

const IDEMPOTENCY_KEY_MAX_LENGTH = 200;

export function normalizeIdempotencyKey(
  value: string | undefined,
): string | undefined {
  const key = value?.trim();
  if (!key) return undefined;
  if (key.length > IDEMPOTENCY_KEY_MAX_LENGTH) {
    throw new BadRequestException(
      `La cabecera Idempotency-Key admite hasta ${IDEMPOTENCY_KEY_MAX_LENGTH} caracteres.`,
    );
  }
  return key;
}
