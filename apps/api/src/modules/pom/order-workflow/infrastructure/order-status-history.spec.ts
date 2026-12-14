import { BadRequestException, ConflictException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  assertOrderStatus,
  normalizeIdempotencyKey,
  recordOrderStatusChange,
  statusChangeInstant,
  type LockedOrderStatus,
} from './order-status-history';

const locked: LockedOrderStatus = {
  organizationId: 'org-1',
  workflowVersionId: 'version-1',
  status: 'PROGRAMADA',
  statusChangedAt: new Date('2026-12-01T10:00:00.000Z'),
};

describe('historial de estados de solicitudes', () => {
  it('deja pasar el cambio si el estado no cambió desde que se leyó', () => {
    expect(() => assertOrderStatus(locked, 'PROGRAMADA')).not.toThrow();
    expect(() => assertOrderStatus(locked, undefined)).not.toThrow();
  });

  it('responde 409 si otro cambió el estado antes', () => {
    expect(() => assertOrderStatus(locked, 'BLOQUEADA')).toThrow(
      ConflictException,
    );
  });

  it('usa la fecha del cambio si es nueva y la hora actual si no cambió', () => {
    const after = new Date('2026-12-02T10:00:00.000Z');
    expect(statusChangeInstant(locked.statusChangedAt, after)).toBe(after);
    expect(statusChangeInstant(null, after)).toBe(after);
    const now = Date.now();
    expect(
      statusChangeInstant(
        locked.statusChangedAt,
        new Date(locked.statusChangedAt!.getTime()),
      ).getTime(),
    ).toBeGreaterThanOrEqual(now);
    expect(
      statusChangeInstant(locked.statusChangedAt, null).getTime(),
    ).toBeGreaterThanOrEqual(now);
  });

  it('limpia la llave de idempotencia y rechaza una demasiado larga', () => {
    expect(normalizeIdempotencyKey(undefined)).toBeUndefined();
    expect(normalizeIdempotencyKey('   ')).toBeUndefined();
    expect(normalizeIdempotencyKey(' abc ')).toBe('abc');
    expect(() => normalizeIdempotencyKey('x'.repeat(201))).toThrow(
      BadRequestException,
    );
  });

  it('escribe la fila del historial con la versión del flujo', async () => {
    const create = jest.fn().mockResolvedValue({});
    const tx = {
      orderStatusChange: { create },
    } as unknown as Prisma.TransactionClient;
    const changedAt = new Date('2026-12-03T10:00:00.000Z');

    await recordOrderStatusChange(tx, {
      organizationId: 'org-1',
      orderId: 'order-1',
      workflowVersionId: 'version-1',
      from: 'PROGRAMADA',
      to: 'CERRADA',
      reason: 'Servicio terminado',
      changedByUserId: 'user-1',
      changedAt,
      idempotencyKey: 'llave-1',
    });

    expect(create).toHaveBeenCalledWith({
      data: {
        organizationId: 'org-1',
        orderId: 'order-1',
        workflowVersionId: 'version-1',
        fromStatus: 'PROGRAMADA',
        toStatus: 'CERRADA',
        reason: 'Servicio terminado',
        changedByUserId: 'user-1',
        changedAt,
        action: null,
        trigger: null,
        idempotencyKey: 'llave-1',
        requirementsSnapshot: Prisma.DbNull,
      },
      select: { id: true },
    });
  });

  it('una salida con correo lo deja en la bandeja de salida en la misma transacción', async () => {
    const create = jest.fn().mockResolvedValue({ id: 'change-1' });
    const createMany = jest.fn().mockResolvedValue({ count: 1 });
    const tx = {
      orderStatusChange: { create },
      workflowEffectOutbox: { createMany },
    } as unknown as Prisma.TransactionClient;

    await recordOrderStatusChange(tx, {
      organizationId: 'org-1',
      orderId: 'order-1',
      workflowVersionId: 'version-1',
      from: 'PROGRAMADA',
      to: 'PENDIENTE_COTIZACION',
      reason: null,
      changedByUserId: 'user-1',
      changedAt: new Date('2026-12-03T10:00:00.000Z'),
      action: 'BACK_TO_QUOTE',
      effects: [
        {
          kind: 'send-email',
          to: { client: true },
          subject: 'Solicitud {folio}',
          body: 'Volvió a cotizar',
        },
      ],
    });

    expect(createMany).toHaveBeenCalledWith({
      data: [
        {
          organizationId: 'org-1',
          orderId: 'order-1',
          statusChangeId: 'change-1',
          effectKey: 'send-email',
          params: {
            to: { client: true },
            subject: 'Solicitud {folio}',
            body: 'Volvió a cotizar',
          },
        },
      ],
    });
  });
});
