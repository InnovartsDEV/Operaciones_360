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
    deleteByStopAndDate: jest.fn(),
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

  it('falls back to the loose clientId string when the client directory has no name', async () => {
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
      label: 'client-unknown',
      estimatedLoad: 0,
      source: 'ROUTE',
    });
  });

  describe('findTimeConflict', () => {
    it('returns null without querying when no pickupTime/durationMinutes is given', async () => {
      const findByVehicleAndDate = jest.fn();
      const service = makeService({ findByVehicleAndDate });

      const result = await service.findTimeConflict(
        'org-1',
        'veh-1',
        '2026-08-27',
        undefined,
        undefined,
      );

      expect(result).toBeNull();
      expect(findByVehicleAndDate).not.toHaveBeenCalled();
    });

    it('returns null when no existing booking overlaps', async () => {
      const service = makeService({
        findByVehicleAndDate: jest.fn().mockResolvedValue([
          {
            id: 'wr-1',
            label: 'RCH-1',
            estimatedLoad: 10,
            sourceType: 'AD_HOC',
            externalRequestId: 'wr-1',
            pickupTime: '14:00',
            durationMinutes: 30,
          },
        ]),
      });

      const result = await service.findTimeConflict(
        'org-1',
        'veh-1',
        '2026-08-27',
        '09:00',
        60,
      );

      expect(result).toBeNull();
    });

    it('returns the conflicting booking when time windows overlap', async () => {
      const service = makeService({
        findByVehicleAndDate: jest.fn().mockResolvedValue([
          {
            id: 'wr-1',
            label: 'RCH-1',
            estimatedLoad: 10,
            sourceType: 'AD_HOC',
            externalRequestId: 'wr-1',
            pickupTime: '09:30',
            durationMinutes: 60,
          },
        ]),
      });

      const result = await service.findTimeConflict(
        'org-1',
        'veh-1',
        '2026-08-27',
        '09:00',
        60,
      );

      expect(result).toEqual({
        id: 'wr-1',
        label: 'RCH-1',
        pickupTime: '09:30',
        durationMinutes: 60,
      });
    });

    it('excludes the booking matching excludeRequestId', async () => {
      const service = makeService({
        findByVehicleAndDate: jest.fn().mockResolvedValue([
          {
            id: 'wr-1',
            label: 'RCH-1',
            estimatedLoad: 10,
            sourceType: 'AD_HOC',
            externalRequestId: 'wr-self',
            pickupTime: '09:30',
            durationMinutes: 60,
          },
        ]),
      });

      const result = await service.findTimeConflict(
        'org-1',
        'veh-1',
        '2026-08-27',
        '09:00',
        60,
        'wr-self',
      );

      expect(result).toBeNull();
    });

    it('ignores bookings without a time slot (legacy data)', async () => {
      const service = makeService({
        findByVehicleAndDate: jest.fn().mockResolvedValue([
          {
            id: 'wr-1',
            label: 'RCH-1',
            estimatedLoad: 10,
            sourceType: 'AD_HOC',
            externalRequestId: 'wr-1',
            pickupTime: null,
            durationMinutes: null,
          },
        ]),
      });

      const result = await service.findTimeConflict(
        'org-1',
        'veh-1',
        '2026-08-27',
        '09:00',
        60,
      );

      expect(result).toBeNull();
    });
  });

  describe('checkAvailability time conflict', () => {
    it('surfaces timeConflict in the result when the new window overlaps an ad-hoc booking', async () => {
      const service = makeService({
        getMaxCapacity: jest.fn().mockResolvedValue(null),
        findByVehicleAndDate: jest.fn().mockResolvedValue([
          {
            id: 'wr-1',
            label: 'RCH-1',
            estimatedLoad: 10,
            sourceType: 'AD_HOC',
            externalRequestId: 'wr-1',
            pickupTime: '09:00',
            durationMinutes: 60,
          },
        ]),
      });

      const result = await service.checkAvailability({
        organizationId: 'org-1',
        vehicleId: 'veh-1',
        date: '2026-08-27',
        estimatedNewLoad: 5,
        pickupTime: '09:30',
        durationMinutes: 30,
      });

      expect(result.timeConflict).toEqual({
        id: 'wr-1',
        label: 'RCH-1',
        pickupTime: '09:00',
        durationMinutes: 60,
      });
    });

    it('leaves timeConflict null when no pickupTime is given', async () => {
      const service = makeService({
        getMaxCapacity: jest.fn().mockResolvedValue(null),
        findByVehicleAndDate: jest.fn().mockResolvedValue([
          {
            id: 'wr-1',
            label: 'RCH-1',
            estimatedLoad: 10,
            sourceType: 'AD_HOC',
            externalRequestId: 'wr-1',
            pickupTime: '09:00',
            durationMinutes: 60,
          },
        ]),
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
