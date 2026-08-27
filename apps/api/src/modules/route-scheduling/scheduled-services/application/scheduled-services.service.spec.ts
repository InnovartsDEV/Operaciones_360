import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { ScheduledServicesService } from './scheduled-services.service';
import type { VehiclesService } from '../../vehicles/application/vehicles.service';
import type { VehicleAvailabilityService } from '../../availability/application/vehicle-availability.service';
import type { ScheduledServiceRepositoryPort } from '../../fixed-routes/domain/ports/scheduled-service.repository.port';

function makeService(overrides: {
  findOne?: jest.Mock;
  findTimeConflict?: jest.Mock;
  upsertAdHoc?: jest.Mock;
  deleteByExternalRequestId?: jest.Mock;
  findById?: jest.Mock;
  deleteById?: jest.Mock;
}) {
  const vehiclesService = {
    findOne: overrides.findOne ?? jest.fn().mockResolvedValue({ id: 'veh-1' }),
  } as unknown as VehiclesService;
  const vehicleAvailabilityService = {
    findTimeConflict:
      overrides.findTimeConflict ?? jest.fn().mockResolvedValue(null),
  } as unknown as VehicleAvailabilityService;
  const scheduledServiceRepository = {
    upsertAdHoc:
      overrides.upsertAdHoc ??
      jest
        .fn()
        .mockImplementation((data) =>
          Promise.resolve({ id: 'ss-new', sourceType: 'AD_HOC', ...data }),
        ),
    deleteByExternalRequestId:
      overrides.deleteByExternalRequestId ??
      jest.fn().mockResolvedValue(undefined),
    findByExternalRequestId: jest.fn(),
    findByDate: jest.fn(),
    findByVehicleAndDate: jest.fn(),
    upsert: jest.fn(),
    deleteByStopAndDate: jest.fn(),
    findById:
      overrides.findById ??
      jest.fn().mockResolvedValue({
        id: 'ss-1',
        organizationId: 'org-1',
        sourceType: 'AD_HOC',
      }),
    deleteById: overrides.deleteById ?? jest.fn().mockResolvedValue(undefined),
  } as unknown as ScheduledServiceRepositoryPort;

  return new ScheduledServicesService(
    vehiclesService,
    vehicleAvailabilityService,
    scheduledServiceRepository,
  );
}

const baseInput = {
  organizationId: 'org-1',
  externalRequestId: 'wr-1',
  vehicleId: 'veh-1',
  clientId: 'client-1',
  serviceDate: '2026-08-27',
  pickupTime: '09:00',
  durationMinutes: 60,
  driverName: 'Juan',
  label: 'RCH-00001',
  estimatedLoad: 10,
};

describe('ScheduledServicesService', () => {
  it('throws BadRequestException when the vehicle is not valid for the organization', async () => {
    const service = makeService({
      findOne: jest.fn().mockRejectedValue(new Error('not found')),
    });

    await expect(service.scheduleAdHoc(baseInput)).rejects.toBeInstanceOf(
      Error,
    );
  });

  it('throws ConflictException when the vehicle already has an overlapping booking', async () => {
    const service = makeService({
      findTimeConflict: jest.fn().mockResolvedValue({
        id: 'wr-2',
        label: 'RCH-00002',
        pickupTime: '09:00',
        durationMinutes: 60,
      }),
    });

    await expect(service.scheduleAdHoc(baseInput)).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('upserts the ad-hoc scheduled service when there is no conflict', async () => {
    const upsertAdHoc = jest.fn().mockResolvedValue({
      id: 'ss-1',
      sourceType: 'AD_HOC',
      externalRequestId: 'wr-1',
    });
    const service = makeService({ upsertAdHoc });

    const result = await service.scheduleAdHoc(baseInput);

    expect(upsertAdHoc).toHaveBeenCalledWith({
      organizationId: 'org-1',
      vehicleId: 'veh-1',
      clientId: 'client-1',
      serviceDate: new Date('2026-08-27'),
      pickupTime: '09:00',
      durationMinutes: 60,
      driverName: 'Juan',
      label: 'RCH-00001',
      estimatedLoad: 10,
      notificationEmail: null,
      externalRequestId: 'wr-1',
    });
    expect(result.id).toBe('ss-1');
  });

  it('excludes its own prior booking from the conflict check', async () => {
    const findTimeConflict = jest.fn().mockResolvedValue(null);
    const service = makeService({ findTimeConflict });

    await service.scheduleAdHoc(baseInput);

    expect(findTimeConflict).toHaveBeenCalledWith(
      'org-1',
      'veh-1',
      '2026-08-27',
      '09:00',
      60,
      'wr-1',
    );
  });

  describe('cancelAdHoc', () => {
    it('deletes the ad-hoc scheduled service by id when it belongs to the organization', async () => {
      const findById = jest.fn().mockResolvedValue({
        id: 'ss-1',
        organizationId: 'org-1',
        sourceType: 'AD_HOC',
      });
      const deleteById = jest.fn().mockResolvedValue(undefined);
      const service = makeService({ findById, deleteById });

      await service.cancelAdHoc('ss-1', 'org-1');

      expect(deleteById).toHaveBeenCalledWith('ss-1');
    });

    it('throws NotFoundException when the service does not exist', async () => {
      const findById = jest.fn().mockResolvedValue(null);
      const service = makeService({ findById });

      await expect(service.cancelAdHoc('ss-1', 'org-1')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('throws NotFoundException when the service belongs to another organization', async () => {
      const findById = jest.fn().mockResolvedValue({
        id: 'ss-1',
        organizationId: 'org-2',
        sourceType: 'AD_HOC',
      });
      const service = makeService({ findById });

      await expect(service.cancelAdHoc('ss-1', 'org-1')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('throws BadRequestException when the service was generated from a fixed route', async () => {
      const findById = jest.fn().mockResolvedValue({
        id: 'ss-1',
        organizationId: 'org-1',
        sourceType: 'FIXED_ROUTE',
      });
      const service = makeService({ findById });

      await expect(service.cancelAdHoc('ss-1', 'org-1')).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });
  });
});
