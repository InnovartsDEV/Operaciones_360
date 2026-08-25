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
  findVehicleLoadsByDate?: jest.Mock;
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
    findVehicleLoadsByDate:
      overrides.findVehicleLoadsByDate ?? jest.fn().mockResolvedValue([]),
    estimateClientDailyLoad:
      overrides.estimateClientDailyLoad ?? jest.fn().mockResolvedValue(null),
    findCommitmentsByDate: jest.fn(),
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
    expect(result.remainingCapacity).toBeNull();
    expect(result.hasCapacity).toBe(true);
  });

  it('merges EXCLUSIVE and ROUTE entries and computes scheduledLoad', async () => {
    const service = makeService({
      getMaxCapacity: jest.fn().mockResolvedValue(1000),
      findVehicleLoadsByDate: jest
        .fn()
        .mockResolvedValue([
          { id: 'wr-1', label: 'RCH-1', estimatedLoad: 100 },
        ]),
      findByVehicleAndDate: jest
        .fn()
        .mockResolvedValue([
          { id: 'ss-1', clientId: 'client-1', vehicleId: 'veh-1' },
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
      { id: 'wr-1', label: 'RCH-1', estimatedLoad: 100, source: 'EXCLUSIVE' },
      { id: 'ss-1', label: 'Cliente Uno', estimatedLoad: 50, source: 'ROUTE' },
    ]);
    expect(result.scheduledLoad).toBe(150);
    expect(result.remainingCapacity).toBe(850);
    expect(result.hasCapacity).toBe(true);
  });

  it('reports hasCapacity false when the new load exceeds remaining capacity', async () => {
    const service = makeService({
      getMaxCapacity: jest.fn().mockResolvedValue(100),
      findVehicleLoadsByDate: jest
        .fn()
        .mockResolvedValue([{ id: 'wr-1', label: 'RCH-1', estimatedLoad: 80 }]),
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
      findByVehicleAndDate: jest
        .fn()
        .mockResolvedValue([
          { id: 'ss-1', clientId: 'client-unknown', vehicleId: 'veh-1' },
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
      const findVehicleLoadsByDate = jest.fn();
      const service = makeService({ findVehicleLoadsByDate });

      const result = await service.findTimeConflict(
        'org-1',
        'veh-1',
        '2026-08-27',
        undefined,
        undefined,
      );

      expect(result).toBeNull();
      expect(findVehicleLoadsByDate).not.toHaveBeenCalled();
    });

    it('returns null when no existing booking overlaps', async () => {
      const service = makeService({
        findVehicleLoadsByDate: jest.fn().mockResolvedValue([
          {
            id: 'wr-1',
            label: 'RCH-1',
            estimatedLoad: 10,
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
        findVehicleLoadsByDate: jest.fn().mockResolvedValue([
          {
            id: 'wr-1',
            label: 'RCH-1',
            estimatedLoad: 10,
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

    it('ignores bookings without a time slot (legacy data)', async () => {
      const service = makeService({
        findVehicleLoadsByDate: jest.fn().mockResolvedValue([
          {
            id: 'wr-1',
            label: 'RCH-1',
            estimatedLoad: 10,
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
    it('surfaces timeConflict in the result when the new window overlaps an exclusive booking', async () => {
      const service = makeService({
        getMaxCapacity: jest.fn().mockResolvedValue(null),
        findVehicleLoadsByDate: jest.fn().mockResolvedValue([
          {
            id: 'wr-1',
            label: 'RCH-1',
            estimatedLoad: 10,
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
        findVehicleLoadsByDate: jest.fn().mockResolvedValue([
          {
            id: 'wr-1',
            label: 'RCH-1',
            estimatedLoad: 10,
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
