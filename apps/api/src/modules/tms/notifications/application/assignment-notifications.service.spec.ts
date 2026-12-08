import { AssignmentNotificationsService } from './assignment-notifications.service';
import type { SchedulingNotificationPort } from '../../domain/ports/scheduling-notification.port';
import type { AssignmentRecipient } from '../domain/recipients';

const baseDetails = {
  kind: 'SERVICIO' as const,
  change: 'ASIGNACION' as const,
  reference: 'RCH-00001',
  vehiclePlate: 'ABC-123',
  previousVehiclePlate: null,
  driverName: 'Juan',
  serviceDate: new Date('2026-08-27'),
  pickupTime: '09:00',
  clientName: null,
  weekdays: null,
  crew: [],
  reason: null,
};

const driver: AssignmentRecipient = {
  name: 'Juan',
  email: 'juan@example.com',
  kind: 'driver',
  role: null,
};

const crewMember: AssignmentRecipient = {
  name: 'Pedro',
  email: 'pedro@example.com',
  kind: 'crew',
  role: 'Auxiliar',
};

describe('AssignmentNotificationsService', () => {
  it('returns a zeroed summary without calling the port when there are no recipients', async () => {
    const notifyAssignment = jest.fn();
    const service = new AssignmentNotificationsService({
      notifyAssignment,
    } as unknown as SchedulingNotificationPort);

    const result = await service.notify([], ['Sin correo'], baseDetails);

    expect(result).toEqual({
      notified: 0,
      failed: 0,
      skipped: ['Sin correo'],
      recipients: [],
    });
    expect(notifyAssignment).not.toHaveBeenCalled();
  });

  it('returns a zeroed summary when no notification port is injected', async () => {
    const service = new AssignmentNotificationsService(undefined);

    const result = await service.notify([driver], [], baseDetails);

    expect(result.notified).toBe(0);
    expect(result.recipients[0]).toMatchObject({
      email: 'juan@example.com',
      sent: false,
    });
  });

  it('deduplicates recipients by email before notifying', async () => {
    const notifyAssignment = jest.fn().mockResolvedValue(undefined);
    const service = new AssignmentNotificationsService({
      notifyAssignment,
    } as unknown as SchedulingNotificationPort);

    const duplicate: AssignmentRecipient = {
      ...driver,
      email: 'JUAN@example.com',
    };
    const result = await service.notify([driver, duplicate], [], baseDetails);

    expect(notifyAssignment).toHaveBeenCalledTimes(1);
    expect(result.notified).toBe(1);
  });

  it('counts failed sends without throwing and reflects them in the summary', async () => {
    const notifyAssignment = jest
      .fn()
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error('smtp down'));
    const service = new AssignmentNotificationsService({
      notifyAssignment,
    } as unknown as SchedulingNotificationPort);

    const result = await service.notify([driver, crewMember], [], baseDetails);

    expect(result.notified).toBe(1);
    expect(result.failed).toBe(1);
    expect(result.recipients).toHaveLength(2);
    expect(
      result.recipients.find((r) => r.email === 'pedro@example.com')?.sent,
    ).toBe(false);
  });
});
