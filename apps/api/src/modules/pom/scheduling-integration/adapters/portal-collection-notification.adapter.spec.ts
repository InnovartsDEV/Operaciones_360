import { PortalCollectionNotificationAdapter } from './portal-collection-notification.adapter';

jest.mock(
  '../../waste-requests/infrastructure/persistence/request-ids-by-service',
  () => ({
    requestIdsByService: jest
      .fn()
      .mockResolvedValue(new Map([['service-1', 'order-1']])),
  }),
);

function build() {
  const createMany = jest.fn<
    Promise<{ count: number }>,
    [{ data: { title: string }[] }]
  >(() => Promise.resolve({ count: 1 }));
  const prisma = {
    clientPortalAccount: {
      findMany: jest
        .fn()
        .mockResolvedValue([
          { userId: 'user-1', user: { email: 'cliente@x.co' } },
        ]),
    },
    client: {
      findFirst: jest.fn().mockResolvedValue({ name: 'Cliente de prueba' }),
    },
    order: {
      findFirst: jest.fn().mockResolvedValue({ id: 'order-1', folio: 'SOL-1' }),
    },
    clientPortalNotification: { createMany },
  };
  const mailer = {
    sendCollectionRecordedEmail: jest.fn().mockResolvedValue(undefined),
  };
  const realtime = { publishClientNotification: jest.fn() };
  const config = { get: jest.fn().mockReturnValue('https://app.test') };
  return {
    createMany,
    mailer,
    realtime,
    adapter: new PortalCollectionNotificationAdapter(
      prisma as never,
      config as never,
      mailer as never,
      realtime as never,
    ),
  };
}

function notification(wasteEnabled: boolean) {
  return {
    organizationId: 'org-1',
    clientId: 'client-1',
    scheduledServiceId: 'service-1',
    serviceNumber: 'SV-1',
    fixedRouteId: null,
    recordedAt: new Date('2026-12-17T15:00:00.000Z'),
    manifestNumber: null,
    wasteEnabled,
    discharges: [
      {
        wasteTypeName: null,
        disposalCellName: 'Celda 1',
        quantity: 2,
        unitName: 'kg',
      },
    ],
  };
}

describe('PortalCollectionNotificationAdapter', () => {
  it('uses servicio wording and Producto fallback without WASTE', async () => {
    const { adapter, createMany, mailer, realtime } = build();

    await adapter.notifyCollectionRecorded(notification(false));

    const data = createMany.mock.calls[0][0].data;
    expect(data[0].title).toBe('Servicio realizado');
    expect(realtime.publishClientNotification).toHaveBeenCalledWith(['user-1']);
    expect(mailer.sendCollectionRecordedEmail).toHaveBeenCalledWith(
      'cliente@x.co',
      expect.objectContaining({
        wasteEnabled: false,
        discharges: [
          expect.objectContaining({
            wasteTypeName: 'Producto',
            disposalCellName: 'Celda 1',
          }),
        ],
      }),
      { organizationId: 'org-1', clientId: 'client-1' },
    );
  });

  it('keeps Recolección and Residuo fallback with WASTE', async () => {
    const { adapter, createMany, mailer } = build();

    await adapter.notifyCollectionRecorded(notification(true));

    const data = createMany.mock.calls[0][0].data;
    expect(data[0].title).toBe('Recolección realizada');
    expect(mailer.sendCollectionRecordedEmail).toHaveBeenCalledWith(
      'cliente@x.co',
      expect.objectContaining({
        wasteEnabled: true,
        discharges: [expect.objectContaining({ wasteTypeName: 'Residuo' })],
      }),
      { organizationId: 'org-1', clientId: 'client-1' },
    );
  });
});
