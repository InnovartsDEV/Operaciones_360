import { WasteRequestScheduleSyncAdapter } from './waste-request-schedule-sync.adapter';

jest.mock('../../waste-requests/application/waste-requests.service', () => ({
  WasteRequestsService: class {},
}));

const REQUEST_ID = '0199a1b2-0000-7000-8000-000000000001';

function makeAdapter(externalRequestId: string | null) {
  const findMany = jest
    .fn()
    .mockResolvedValue(
      externalRequestId ? [{ id: 'svc-1', externalRequestId }] : [],
    );
  const syncAfterServiceChange = jest.fn().mockResolvedValue(undefined);
  const adapter = new WasteRequestScheduleSyncAdapter(
    { tripStop: { findMany } } as never,
    { get: () => ({ syncAfterServiceChange }) } as never,
  );
  return { adapter, syncAfterServiceChange };
}

describe('WasteRequestScheduleSyncAdapter', () => {
  it('resyncs the linked waste request when a service changes', async () => {
    const { adapter, syncAfterServiceChange } = makeAdapter(REQUEST_ID);

    await adapter.onServiceUpdated({
      serviceId: 'svc-1',
      organizationId: 'org-1',
      vehicleId: 'veh-2',
      driverName: 'Ana',
      serviceDate: new Date('2026-10-07T00:00:00.000Z'),
      pickupTime: '09:30',
    });

    expect(syncAfterServiceChange).toHaveBeenCalledWith('org-1', REQUEST_ID);
  });

  it('resyncs the linked waste request when a service is cancelled', async () => {
    const { adapter, syncAfterServiceChange } = makeAdapter(REQUEST_ID);

    await adapter.onServiceCancelled({
      serviceId: 'svc-1',
      organizationId: 'org-1',
      externalRequestId: REQUEST_ID,
    });

    expect(syncAfterServiceChange).toHaveBeenCalledWith('org-1', REQUEST_ID);
  });

  it('does nothing for services without a waste request', async () => {
    const { adapter, syncAfterServiceChange } = makeAdapter(null);

    await adapter.onServiceUpdated({
      serviceId: 'svc-1',
      organizationId: 'org-1',
      vehicleId: 'veh-2',
      driverName: 'Ana',
      serviceDate: new Date('2026-10-07T00:00:00.000Z'),
      pickupTime: '09:30',
    });

    expect(syncAfterServiceChange).not.toHaveBeenCalled();
  });
});
