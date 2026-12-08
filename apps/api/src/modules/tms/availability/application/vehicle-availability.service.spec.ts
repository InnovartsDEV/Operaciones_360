import { BadRequestException } from '@nestjs/common';
import { VehicleAvailabilityService } from './vehicle-availability.service';
import type { VehiclesService } from '../../vehicles/application/vehicles.service';
import type { VehicleCapacityPort } from '../../domain/ports/vehicle-capacity.port';
import type { ExclusiveDemandPort } from '../../domain/ports/exclusive-demand.port';
import type { ClientDirectoryPort } from '../../domain/ports/client-directory.port';
import type { ScheduledServiceRepositoryPort } from '../../fixed-routes/domain/ports/scheduled-service.repository.port';

function makeService(overrides: {
  findOne?: jest.Mock;
  getMaxCapacity?: jest.Mock;
  estimateClientDailyLoad?: jest.Mock;
  findClientName?: jest.Mock;
  findByVehicleAndDate?: jest.Mock;
}) {
  const vehiclesService = {
    findOne: overrides.findOne ?? jest.fn().mockResolvedValue({ id: 'veh-1' }),
  } as unknown as VehiclesService;
  const vehicleCapacity = {
    getMaxCapacity:
      overrides.getMaxCapacity ?? jest.fn().mockResolvedValue(null),
  } as unknown as VehicleCapacityPort;
  const exclusiveDemand = {
    estimateClientDailyLoad:
      overrides.estimateClientDailyLoad ?? jest.fn().mockResolvedValue(null),
  } as unknown as ExclusiveDemandPort;
  const clientDirectory = {
    findClientName:
      overrides.findClientName ?? jest.fn().mockResolvedValue(null),
  } as unknown as ClientDirectoryPort;
  const scheduledServiceRepository = {
    findByVehicleAndDate:
      overrides.findByVehicleAndDate ?? jest.fn().mockResolvedValue([]),
    findByDate: jest.fn(),
    upsert: jest.fn(),
    upsertAdHoc: jest.fn(),
    deleteByExternalRequestId: jest.fn(),
    findByExternalRequestId: jest.fn(),
  } as unknown as ScheduledServiceRepositoryPort;

  return new VehicleAvailabilityService(
    vehiclesService,
    vehicleCapacity,
    exclusiveDemand,
    clientDirectory,
    scheduledServiceRepository,
  );
}

describe('VehicleAvailabilityService', () => {
  it('throws BadRequestException when the vehicle is not found', async () => {
    const service = makeService({
      findOne: jest.fn().mockRejectedValue(new Error('not found')),
    });

    await expect(
      service.checkAvailability({
        organizationId: 'org-1',
        vehicleId: 'missing',
        date: '2026-08-27',
        estimatedNewLoad: 10,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('treats null maxCapacity as unlimited (remainingCapacity null, hasCapacity true)', async () => {
    const service = makeService({
      getMaxCapacity: jest.fn().mockResolvedValue(null),
    });

    const result = await service.checkAvailability({
      organizationId: 'org-1',
      vehicleId: 'veh-1',
      date: '2026-08-27',
      estimatedNewLoad: 500,
    });

    expect(result.maxCapacity).toBeNull();
    expect(result.maxCapacityUnit).toBeNull();
    expect(result.remainingCapacity).toBeNull();
    expect(result.hasCapacity).toBe(true);
  });

  it('returns maxCapacityUnit null when the port resolves no unit', async () => {
    const service = makeService({
      getMaxCapacity: jest.fn().mockResolvedValue({ value: 1000, unit: null }),
    });

    const result = await service.checkAvailability({
      organizationId: 'org-1',
      vehicleId: 'veh-1',
      date: '2026-08-27',
      estimatedNewLoad: 5,
    });

    expect(result.maxCapacity).toBe(1000);
    expect(result.maxCapacityUnit).toBeNull();
  });

  it('surfaces maxCapacityUnit when the port resolves a unit', async () => {
    const service = makeService({
      getMaxCapacity: jest
        .fn()
        .mockResolvedValue({ value: 1000, unit: 'Toneladas' }),
    });

    const result = await service.checkAvailability({
      organizationId: 'org-1',
      vehicleId: 'veh-1',
      date: '2026-08-27',
      estimatedNewLoad: 5,
    });

    expect(result.maxCapacity).toBe(1000);
    expect(result.maxCapacityUnit).toBe('Toneladas');
  });

  it('merges AD_HOC and ROUTE entries and computes scheduledLoad', async () => {
    const service = makeService({
      getMaxCapacity: jest.fn().mockResolvedValue({ value: 1000, unit: null }),
      findByVehicleAndDate: jest.fn().mockResolvedValue([
        {
          id: 'wr-1',
          label: 'RCH-1',
          estimatedLoad: 100,
          sourceType: 'AD_HOC',
          externalRequestId: 'wr-1',
        },
        {
          id: 'ss-1',
          clientId: 'client-1',
          vehicleId: 'veh-1',
          sourceType: 'FIXED_ROUTE',
        },
      ]),
      estimateClientDailyLoad: jest.fn().mockResolvedValue(50),
      findClientName: jest.fn().mockResolvedValue('Cliente Uno'),
    });

    const result = await service.checkAvailability({
      organizationId: 'org-1',
      vehicleId: 'veh-1',
      date: '2026-08-27',
      estimatedNewLoad: 200,
    });

    expect(result.existingServices).toEqual([
      { id: 'wr-1', label: 'RCH-1', estimatedLoad: 100, source: 'AD_HOC' },
      { id: 'ss-1', label: 'Cliente Uno', estimatedLoad: 50, source: 'ROUTE' },
    ]);
    expect(result.scheduledLoad).toBe(150);
    expect(result.remainingCapacity).toBe(850);
    expect(result.hasCapacity).toBe(true);
  });

  it('reports hasCapacity false when the new load exceeds remaining capacity', async () => {
    const service = makeService({
      getMaxCapacity: jest.fn().mockResolvedValue({ value: 100, unit: null }),
      findByVehicleAndDate: jest.fn().mockResolvedValue([
        {
          id: 'wr-1',
          label: 'RCH-1',
          estimatedLoad: 80,
          sourceType: 'AD_HOC',
          externalRequestId: 'wr-1',
        },
      ]),
    });

    const result = await service.checkAvailability({
      organizationId: 'org-1',
      vehicleId: 'veh-1',
      date: '2026-08-27',
      estimatedNewLoad: 50,
    });

    expect(result.remainingCapacity).toBe(20);
    expect(result.hasCapacity).toBe(false);
  });

  it('shows a readable label instead of the clientId when the client directory has no name', async () => {
    const service = makeService({
      getMaxCapacity: jest.fn().mockResolvedValue(null),
      findByVehicleAndDate: jest.fn().mockResolvedValue([
        {
          id: 'ss-1',
          clientId: 'client-unknown',
          vehicleId: 'veh-1',
          sourceType: 'FIXED_ROUTE',
        },
      ]),
      findClientName: jest.fn().mockResolvedValue(null),
      estimateClientDailyLoad: jest.fn().mockResolvedValue(null),
    });

    const result = await service.checkAvailability({
      organizationId: 'org-1',
      vehicleId: 'veh-1',
      date: '2026-08-27',
      estimatedNewLoad: 0,
    });

    expect(result.existingServices[0]).toEqual({
      id: 'ss-1',
      label: 'Cliente de ruta fija',
      estimatedLoad: 0,
      source: 'ROUTE',
    });
  });

  describe('findTimeConflict', () => {
    const booking = (overrides: Record<string, unknown> = {}) => ({
      id: 'wr-1',
      label: 'RCH-1',
      estimatedLoad: 10,
      sourceType: 'AD_HOC',
      externalRequestId: 'wr-1',
      pickupTime: '09:00',
      ...overrides,
    });

    it('returns null without querying when no pickupTime is given', async () => {
      const findByVehicleAndDate = jest.fn();
      const service = makeService({ findByVehicleAndDate });

      const result = await service.findTimeConflict(
        'org-1',
        'veh-1',
        '2026-08-27',
        undefined,
      );

      expect(result).toBeNull();
      expect(findByVehicleAndDate).not.toHaveBeenCalled();
    });

    it('returns null when the other booking is at a different time', async () => {
      const service = makeService({
        findByVehicleAndDate: jest
          .fn()
          .mockResolvedValue([booking({ pickupTime: '09:30' })]),
      });

      const result = await service.findTimeConflict(
        'org-1',
        'veh-1',
        '2026-08-27',
        '09:00',
      );

      expect(result).toBeNull();
    });

    it('returns the conflicting booking when it has the same pickup time', async () => {
      const service = makeService({
        findByVehicleAndDate: jest.fn().mockResolvedValue([booking()]),
      });

      const result = await service.findTimeConflict(
        'org-1',
        'veh-1',
        '2026-08-27',
        '09:00',
      );

      expect(result).toEqual({
        id: 'wr-1',
        label: 'RCH-1',
        pickupTime: '09:00',
      });
    });

    it('detects a booking of the same request at the same time', async () => {
      const service = makeService({
        findByVehicleAndDate: jest
          .fn()
          .mockResolvedValue([booking({ externalRequestId: 'wr-self' })]),
      });

      const result = await service.findTimeConflict(
        'org-1',
        'veh-1',
        '2026-08-27',
        '09:00',
      );

      expect(result).not.toBeNull();
    });

    it('ignores cancelled bookings', async () => {
      const service = makeService({
        findByVehicleAndDate: jest
          .fn()
          .mockResolvedValue([booking({ status: 'CANCELADO' })]),
      });

      const result = await service.findTimeConflict(
        'org-1',
        'veh-1',
        '2026-08-27',
        '09:00',
      );

      expect(result).toBeNull();
    });

    it('excludes the booking matching excludeServiceId', async () => {
      const service = makeService({
        findByVehicleAndDate: jest.fn().mockResolvedValue([booking()]),
      });

      const result = await service.findTimeConflict(
        'org-1',
        'veh-1',
        '2026-08-27',
        '09:00',
        'wr-1',
      );

      expect(result).toBeNull();
    });

    it('detects a fixed route service at the same pickup time', async () => {
      const service = makeService({
        findByVehicleAndDate: jest.fn().mockResolvedValue([
          booking({
            id: 'ss-route',
            sourceType: 'FIXED_ROUTE',
            externalRequestId: null,
            label: null,
            serviceNumber: 'SRV-000005',
            pickupTime: '08:00',
          }),
        ]),
      });

      const result = await service.findTimeConflict(
        'org-1',
        'veh-1',
        '2026-10-29',
        '08:00',
        'ss-moved',
      );

      expect(result).toEqual({
        id: 'ss-route',
        label: 'SRV-000005',
        pickupTime: '08:00',
      });
    });

    it('names the conflict by service number before the label', async () => {
      const service = makeService({
        findByVehicleAndDate: jest
          .fn()
          .mockResolvedValue([booking({ serviceNumber: 'SRV-000035' })]),
      });

      const result = await service.findTimeConflict(
        'org-1',
        'veh-1',
        '2026-08-27',
        '09:00',
      );

      expect(result?.label).toBe('SRV-000035');
    });

    it('never names the conflict by its id', async () => {
      const service = makeService({
        findByVehicleAndDate: jest.fn().mockResolvedValue([
          booking({
            id: '01a1545f-2f8a-4c1e-9d2b-000000000000',
            label: null,
            serviceNumber: null,
          }),
        ]),
      });

      const result = await service.findTimeConflict(
        'org-1',
        'veh-1',
        '2026-08-27',
        '09:00',
      );

      expect(result?.label).toBe('sin número');
    });

    it('ignores bookings without a pickup time', async () => {
      const service = makeService({
        findByVehicleAndDate: jest
          .fn()
          .mockResolvedValue([booking({ pickupTime: null })]),
      });

      const result = await service.findTimeConflict(
        'org-1',
        'veh-1',
        '2026-08-27',
        '09:00',
      );

      expect(result).toBeNull();
    });
  });

  describe('checkAvailability time conflict', () => {
    const adHocBooking = {
      id: 'wr-1',
      label: 'RCH-1',
      estimatedLoad: 10,
      sourceType: 'AD_HOC',
      externalRequestId: 'wr-1',
      pickupTime: '09:00',
    };

    it('surfaces timeConflict when an ad-hoc booking has the same pickup time', async () => {
      const service = makeService({
        getMaxCapacity: jest.fn().mockResolvedValue(null),
        findByVehicleAndDate: jest.fn().mockResolvedValue([adHocBooking]),
      });

      const result = await service.checkAvailability({
        organizationId: 'org-1',
        vehicleId: 'veh-1',
        date: '2026-08-27',
        estimatedNewLoad: 5,
        pickupTime: '09:00',
      });

      expect(result.timeConflict).toEqual({
        id: 'wr-1',
        label: 'RCH-1',
        pickupTime: '09:00',
      });
    });

    it('surfaces timeConflict when a fixed route service has the same pickup time', async () => {
      const service = makeService({
        getMaxCapacity: jest.fn().mockResolvedValue(null),
        findByVehicleAndDate: jest.fn().mockResolvedValue([
          {
            ...adHocBooking,
            id: 'ss-route',
            sourceType: 'FIXED_ROUTE',
            externalRequestId: null,
            clientId: null,
            serviceNumber: 'SRV-000005',
          },
        ]),
      });

      const result = await service.checkAvailability({
        organizationId: 'org-1',
        vehicleId: 'veh-1',
        date: '2026-08-27',
        estimatedNewLoad: 5,
        pickupTime: '09:00',
      });

      expect(result.timeConflict).toEqual({
        id: 'ss-route',
        label: 'SRV-000005',
        pickupTime: '09:00',
      });
    });

    it('leaves timeConflict null for a different pickup time', async () => {
      const service = makeService({
        getMaxCapacity: jest.fn().mockResolvedValue(null),
        findByVehicleAndDate: jest.fn().mockResolvedValue([adHocBooking]),
      });

      const result = await service.checkAvailability({
        organizationId: 'org-1',
        vehicleId: 'veh-1',
        date: '2026-08-27',
        estimatedNewLoad: 5,
        pickupTime: '09:30',
      });

      expect(result.timeConflict).toBeNull();
    });

    it('leaves timeConflict null when no pickupTime is given', async () => {
      const service = makeService({
        getMaxCapacity: jest.fn().mockResolvedValue(null),
        findByVehicleAndDate: jest.fn().mockResolvedValue([adHocBooking]),
      });

      const result = await service.checkAvailability({
        organizationId: 'org-1',
        vehicleId: 'veh-1',
        date: '2026-08-27',
        estimatedNewLoad: 5,
      });

      expect(result.timeConflict).toBeNull();
    });
  });
});
