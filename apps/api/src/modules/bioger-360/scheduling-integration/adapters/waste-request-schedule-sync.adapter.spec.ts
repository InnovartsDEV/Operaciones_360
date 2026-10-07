import { WasteRequestScheduleSyncAdapter } from './waste-request-schedule-sync.adapter';

describe('WasteRequestScheduleSyncAdapter', () => {
  it('updates the scheduled fields of the linked waste request', async () => {
    const updateMany = jest.fn().mockResolvedValue({ count: 1 });
    const adapter = new WasteRequestScheduleSyncAdapter({
      wasteRequest: { updateMany },
    } as never);
    const serviceDate = new Date('2026-10-07T00:00:00.000Z');

    await adapter.onServiceUpdated({
      serviceId: 'svc-1',
      organizationId: 'org-1',
      vehicleId: 'veh-2',
      driverName: 'Ana',
      serviceDate,
      pickupTime: '09:30',
      durationMinutes: 60,
    });

    expect(updateMany).toHaveBeenCalledWith({
      where: { organizationId: 'org-1', scheduledServiceId: 'svc-1' },
      data: {
        scheduledVehicleId: 'veh-2',
        scheduledDriverName: 'Ana',
        scheduledPickupDate: serviceDate,
        scheduledPickupTime: '09:30',
        scheduledDurationMinutes: 60,
      },
    });
  });
});
