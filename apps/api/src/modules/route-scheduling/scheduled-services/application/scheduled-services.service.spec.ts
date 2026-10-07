import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { ScheduledServicesService } from './scheduled-services.service';
import type { VehiclesService } from '../../vehicles/application/vehicles.service';
import type { VehicleAvailabilityService } from '../../availability/application/vehicle-availability.service';
import type { VehicleAssignmentsService } from '../../fleets/vehicle-assignments/application/vehicle-assignments.service';
import type { DriversService } from '../../fleets/drivers/application/drivers.service';
import {
  ScheduledServiceLockedError,
  type ScheduledServiceRepositoryPort,
} from '../../fixed-routes/domain/ports/scheduled-service.repository.port';
import type {
  RecordScheduledServiceResultInput,
  ScheduledServiceResultRepositoryPort,
} from '../../fixed-routes/domain/ports/scheduled-service-result.repository.port';
import type { ClientDirectoryPort } from '../../domain/ports/client-directory.port';
import type { SchedulingNotificationPort } from '../../domain/ports/scheduling-notification.port';
import type { AssignmentNotificationsService } from '../../notifications/application/assignment-notifications.service';
import type { ScheduledServiceChangePort } from '../../domain/ports/scheduled-service-change.port';

const existingService = {
  id: 'ss-1',
  organizationId: 'org-1',
  sourceType: 'AD_HOC',
  status: 'PROGRAMADO',
  priority: 'MEDIA',
  vehicleId: 'veh-1',
  clientId: 'client-1',
  driverId: 'drv-1',
  driverName: 'Juan',
  serviceDate: new Date('2026-08-27T00:00:00.000Z'),
  pickupTime: '09:00',
  durationMinutes: 60,
  label: 'Puntual',
  estimatedLoad: 10,
  serviceNumber: 'SVC-1',
  externalRequestId: 'native:abc',
  crew: [],
};

function makeService(overrides: {
  findOne?: jest.Mock;
  findTimeConflict?: jest.Mock;
  upsertAdHoc?: jest.Mock;
  deleteByExternalRequestId?: jest.Mock;
  findById?: jest.Mock;
  deleteById?: jest.Mock;
  findActiveByVehicleId?: jest.Mock;
  findDriverOne?: jest.Mock;
  findAllDrivers?: jest.Mock;
  notifyUrgentServiceToCrew?: jest.Mock;
  notificationPort?: SchedulingNotificationPort | undefined;
  updatePriority?: jest.Mock;
  updateStatus?: jest.Mock;
  recordResultUpsert?: jest.Mock;
  notify?: jest.Mock;
  hasDisposalTripEntry?: jest.Mock;
  updateService?: jest.Mock;
  onServiceUpdated?: jest.Mock;
}) {
  const vehiclesService = {
    findOne: overrides.findOne ?? jest.fn().mockResolvedValue({ id: 'veh-1' }),
  } as unknown as VehiclesService;
  const vehicleAvailabilityService = {
    findTimeConflict:
      overrides.findTimeConflict ?? jest.fn().mockResolvedValue(null),
  } as unknown as VehicleAvailabilityService;
  const vehicleAssignmentsService = {
    findActiveByVehicleId:
      overrides.findActiveByVehicleId ?? jest.fn().mockResolvedValue([]),
  } as unknown as VehicleAssignmentsService;
  const driversService = {
    findAll: overrides.findAllDrivers ?? jest.fn().mockResolvedValue([]),
    findOne:
      overrides.findDriverOne ??
      jest.fn().mockResolvedValue({ id: 'drv-1', email: 'driver@example.com' }),
  } as unknown as DriversService;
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
    updateService:
      overrides.updateService ??
      jest
        .fn()
        .mockImplementation((id: string, data: Record<string, unknown>) =>
          Promise.resolve({
            ...existingService,
            id,
            ...Object.fromEntries(
              Object.entries(data).filter(([, value]) => value !== undefined),
            ),
            crew: (data.crew as unknown[] | undefined) ?? [],
          }),
        ),
    hasDisposalTripEntry:
      overrides.hasDisposalTripEntry ?? jest.fn().mockResolvedValue(false),
    updateStatus:
      overrides.updateStatus ??
      jest
        .fn()
        .mockImplementation(
          (id: string, status: string, completedAt: Date | null) =>
            Promise.resolve({
              id,
              organizationId: 'org-1',
              status,
              completedAt,
            }),
        ),
    updatePriority:
      overrides.updatePriority ??
      jest.fn().mockImplementation((id: string, priority: string) =>
        Promise.resolve({
          id,
          organizationId: 'org-1',
          sourceType: 'AD_HOC',
          vehicleId: 'veh-1',
          priority,
        }),
      ),
  } as unknown as ScheduledServiceRepositoryPort;
  const scheduledServiceResultRepository = {
    upsert:
      overrides.recordResultUpsert ??
      jest.fn().mockImplementation((input: RecordScheduledServiceResultInput) =>
        Promise.resolve({
          id: 'ssr-1',
          organizationId: input.organizationId,
          scheduledServiceId: input.scheduledServiceId,
          executionResult: input.executionResult,
          servicesAttendedCount: input.servicesAttendedCount,
          recordedAt: new Date(),
          recordedByMemberId: null,
          createdAt: new Date(),
          discharges: input.discharges,
        }),
      ),
    findByScheduledServiceId: jest.fn(),
  } as unknown as ScheduledServiceResultRepositoryPort;
  const clientDirectoryPort = {
    findClientName: jest.fn().mockResolvedValue(null),
  } as unknown as ClientDirectoryPort;
  const notificationPort =
    overrides.notificationPort !== undefined
      ? overrides.notificationPort
      : ({
          notifyUpcomingService: jest.fn(),
          notifyUrgentServiceToCrew:
            overrides.notifyUrgentServiceToCrew ??
            jest.fn().mockResolvedValue(undefined),
          notifyAssignment: jest.fn().mockResolvedValue(undefined),
        } as unknown as SchedulingNotificationPort);
  const assignmentNotifications = {
    notify:
      overrides.notify ??
      jest.fn().mockResolvedValue({
        notified: 0,
        failed: 0,
        skipped: [],
        recipients: [],
      }),
  } as unknown as AssignmentNotificationsService;
  return new ScheduledServicesService(
    vehiclesService,
    vehicleAvailabilityService,
    vehicleAssignmentsService,
    driversService,
    scheduledServiceRepository,
    scheduledServiceResultRepository,
    clientDirectoryPort,
    assignmentNotifications,
    notificationPort,
    {
      onServiceUpdated:
        overrides.onServiceUpdated ?? jest.fn().mockResolvedValue(undefined),
    } as unknown as ScheduledServiceChangePort,
  );
}

type NotifyCall = [unknown[], string[], { change: string }];

const notifyCalls = (notify: jest.Mock) => notify.mock.calls as NotifyCall[];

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
  priority: 'MEDIA' as const,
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
      crew: [],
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
      driverId: null,
      driverName: 'Juan',
      label: 'RCH-00001',
      estimatedLoad: 10,
      notificationEmail: null,
      externalRequestId: 'wr-1',
      priority: 'MEDIA',
      crew: [],
    });
    expect(result.service.id).toBe('ss-1');
  });

  describe('driver resolution from vehicle assignments', () => {
    const withoutDriver = { ...baseInput, driverName: null };

    it('persists the single active assigned driver when none is given', async () => {
      const upsertAdHoc = jest
        .fn()
        .mockImplementation((data) =>
          Promise.resolve({ id: 'ss-new', sourceType: 'AD_HOC', ...data }),
        );
      const service = makeService({
        upsertAdHoc,
        findActiveByVehicleId: jest
          .fn()
          .mockResolvedValue([{ driverId: 'drv-9' }]),
        findDriverOne: jest
          .fn()
          .mockResolvedValue({ id: 'drv-9', name: 'Ana', email: 'a@x.co' }),
      });

      await service.scheduleAdHoc(withoutDriver);

      expect(upsertAdHoc).toHaveBeenCalledWith(
        expect.objectContaining({ driverId: 'drv-9', driverName: 'Ana' }),
      );
    });

    it('leaves the driver empty when the vehicle has several active drivers', async () => {
      const upsertAdHoc = jest
        .fn()
        .mockImplementation((data) =>
          Promise.resolve({ id: 'ss-new', sourceType: 'AD_HOC', ...data }),
        );
      const service = makeService({
        upsertAdHoc,
        findActiveByVehicleId: jest
          .fn()
          .mockResolvedValue([{ driverId: 'drv-1' }, { driverId: 'drv-2' }]),
        findDriverOne: jest
          .fn()
          .mockImplementation((id: string) =>
            Promise.resolve({ id, name: id, email: `${id}@x.co` }),
          ),
      });

      await service.scheduleAdHoc(withoutDriver);

      expect(upsertAdHoc).toHaveBeenCalledWith(
        expect.objectContaining({ driverId: null, driverName: null }),
      );
    });

    it('links the driver id when the typed name matches exactly one active driver', async () => {
      const upsertAdHoc = jest
        .fn()
        .mockImplementation((data) =>
          Promise.resolve({ id: 'ss-new', sourceType: 'AD_HOC', ...data }),
        );
      const service = makeService({
        upsertAdHoc,
        findAllDrivers: jest.fn().mockResolvedValue([
          { id: 'drv-7', name: 'juan ', isActive: true, deletedAt: null },
          { id: 'drv-8', name: 'Pedro', isActive: true, deletedAt: null },
        ]),
      });

      await service.scheduleAdHoc(baseInput);

      expect(upsertAdHoc).toHaveBeenCalledWith(
        expect.objectContaining({ driverId: 'drv-7', driverName: 'Juan' }),
      );
    });

    it('leaves the driver id empty when the typed name is ambiguous or inactive', async () => {
      const upsertAdHoc = jest
        .fn()
        .mockImplementation((data) =>
          Promise.resolve({ id: 'ss-new', sourceType: 'AD_HOC', ...data }),
        );
      const service = makeService({
        upsertAdHoc,
        findAllDrivers: jest.fn().mockResolvedValue([
          { id: 'drv-7', name: 'Juan', isActive: true, deletedAt: null },
          { id: 'drv-9', name: 'Juan', isActive: true, deletedAt: null },
          { id: 'drv-10', name: 'Juan', isActive: false, deletedAt: null },
        ]),
      });

      await service.scheduleAdHoc(baseInput);

      expect(upsertAdHoc).toHaveBeenCalledWith(
        expect.objectContaining({ driverId: null, driverName: 'Juan' }),
      );
    });

    it('keeps the typed driver name and ignores assignments when a name is provided', async () => {
      const upsertAdHoc = jest
        .fn()
        .mockImplementation((data) =>
          Promise.resolve({ id: 'ss-new', sourceType: 'AD_HOC', ...data }),
        );
      const service = makeService({
        upsertAdHoc,
        findActiveByVehicleId: jest
          .fn()
          .mockResolvedValue([{ driverId: 'drv-9' }]),
        findDriverOne: jest
          .fn()
          .mockResolvedValue({ id: 'drv-9', name: 'Ana', email: 'a@x.co' }),
      });

      await service.scheduleAdHoc(baseInput);

      expect(upsertAdHoc).toHaveBeenCalledWith(
        expect.objectContaining({ driverId: null, driverName: 'Juan' }),
      );
    });
  });

  it('throws ConflictException and does not notify when the service was already collected', async () => {
    const upsertAdHoc = jest
      .fn()
      .mockRejectedValue(new ScheduledServiceLockedError());
    const notify = jest.fn();
    const service = makeService({ upsertAdHoc, notify });

    await expect(service.scheduleAdHoc(baseInput)).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(notify).not.toHaveBeenCalled();
  });

  describe('crew notification on priority', () => {
    it('does not notify the crew when priority is BAJA or MEDIA', async () => {
      const notifyUrgentServiceToCrew = jest.fn();
      const findActiveByVehicleId = jest
        .fn()
        .mockResolvedValue([{ driverId: 'drv-1' }]);
      const service = makeService({
        notifyUrgentServiceToCrew,
        findActiveByVehicleId,
      });

      await service.scheduleAdHoc(baseInput);

      expect(notifyUrgentServiceToCrew).not.toHaveBeenCalled();
    });

    it('notifies each actively assigned driver by email when priority is URGENTE', async () => {
      const notifyUrgentServiceToCrew = jest.fn().mockResolvedValue(undefined);
      const findActiveByVehicleId = jest
        .fn()
        .mockResolvedValue([{ driverId: 'drv-1' }, { driverId: 'drv-2' }]);
      const findDriverOne = jest
        .fn()
        .mockImplementation((id: string) =>
          Promise.resolve({ id, email: `${id}@example.com` }),
        );
      const service = makeService({
        notifyUrgentServiceToCrew,
        findActiveByVehicleId,
        findDriverOne,
      });

      await service.scheduleAdHoc({ ...baseInput, priority: 'URGENTE' });

      expect(notifyUrgentServiceToCrew).toHaveBeenCalledTimes(2);
      expect(notifyUrgentServiceToCrew).toHaveBeenCalledWith(
        'drv-1@example.com',
        expect.objectContaining({ priority: 'URGENTE' }),
      );
      expect(notifyUrgentServiceToCrew).toHaveBeenCalledWith(
        'drv-2@example.com',
        expect.objectContaining({ priority: 'URGENTE' }),
      );
    });

    it('does not throw and still returns the created service when the notification fails', async () => {
      const findActiveByVehicleId = jest
        .fn()
        .mockResolvedValue([{ driverId: 'drv-1' }]);
      const notifyUrgentServiceToCrew = jest
        .fn()
        .mockRejectedValue(new Error('smtp down'));
      const service = makeService({
        notifyUrgentServiceToCrew,
        findActiveByVehicleId,
      });

      const result = await service.scheduleAdHoc({
        ...baseInput,
        priority: 'ALTA',
      });

      expect(result.service.id).toBe('ss-new');
    });

    it('does nothing when no crew is assigned to the vehicle', async () => {
      const notifyUrgentServiceToCrew = jest.fn();
      const findActiveByVehicleId = jest.fn().mockResolvedValue([]);
      const service = makeService({
        notifyUrgentServiceToCrew,
        findActiveByVehicleId,
      });

      await service.scheduleAdHoc({ ...baseInput, priority: 'URGENTE' });

      expect(notifyUrgentServiceToCrew).not.toHaveBeenCalled();
    });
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

  describe('updatePriority', () => {
    it('throws NotFoundException when the service does not exist', async () => {
      const findById = jest.fn().mockResolvedValue(null);
      const service = makeService({ findById });

      await expect(
        service.updatePriority('ss-1', 'org-1', 'URGENTE'),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('throws NotFoundException when the service belongs to another organization', async () => {
      const findById = jest.fn().mockResolvedValue({
        id: 'ss-1',
        organizationId: 'org-2',
        sourceType: 'AD_HOC',
      });
      const service = makeService({ findById });

      await expect(
        service.updatePriority('ss-1', 'org-1', 'URGENTE'),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('persists the new priority and returns the updated service', async () => {
      const updatePriority = jest.fn().mockResolvedValue({
        id: 'ss-1',
        organizationId: 'org-1',
        sourceType: 'AD_HOC',
        vehicleId: 'veh-1',
        priority: 'ALTA',
      });
      const service = makeService({ updatePriority });

      const result = await service.updatePriority('ss-1', 'org-1', 'ALTA');

      expect(updatePriority).toHaveBeenCalledWith('ss-1', 'ALTA');
      expect(result.priority).toBe('ALTA');
    });

    it('notifies the crew when the new priority is ALTA or URGENTE', async () => {
      const notifyUrgentServiceToCrew = jest.fn().mockResolvedValue(undefined);
      const findActiveByVehicleId = jest
        .fn()
        .mockResolvedValue([{ driverId: 'drv-1' }]);
      const service = makeService({
        notifyUrgentServiceToCrew,
        findActiveByVehicleId,
      });

      await service.updatePriority('ss-1', 'org-1', 'URGENTE');

      expect(notifyUrgentServiceToCrew).toHaveBeenCalledWith(
        'driver@example.com',
        expect.objectContaining({ priority: 'URGENTE' }),
      );
    });

    it('does not notify the crew when the new priority is BAJA or MEDIA', async () => {
      const notifyUrgentServiceToCrew = jest.fn();
      const findActiveByVehicleId = jest
        .fn()
        .mockResolvedValue([{ driverId: 'drv-1' }]);
      const service = makeService({
        notifyUrgentServiceToCrew,
        findActiveByVehicleId,
      });

      await service.updatePriority('ss-1', 'org-1', 'MEDIA');

      expect(notifyUrgentServiceToCrew).not.toHaveBeenCalled();
    });
  });

  describe('recordResult', () => {
    it('throws NotFoundException when the service does not exist', async () => {
      const findById = jest.fn().mockResolvedValue(null);
      const service = makeService({ findById });

      await expect(
        service.recordResult('ss-1', 'org-1', 'user-1', {
          executionResult: 'EJECUTADO',
          servicesAttendedCount: 3,
          discharges: [],
        }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('throws NotFoundException when the service belongs to another organization', async () => {
      const findById = jest.fn().mockResolvedValue({
        id: 'ss-1',
        organizationId: 'org-2',
        sourceType: 'AD_HOC',
      });
      const service = makeService({ findById });

      await expect(
        service.recordResult('ss-1', 'org-1', 'user-1', {
          executionResult: 'EJECUTADO',
          servicesAttendedCount: 3,
          discharges: [],
        }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('delegates to the result repository and returns the recorded result', async () => {
      const recordResultUpsert = jest.fn().mockResolvedValue({
        id: 'ssr-1',
        organizationId: 'org-1',
        scheduledServiceId: 'ss-1',
        executionResult: 'PARCIAL',
        servicesAttendedCount: 2,
        recordedAt: new Date(),
        recordedByMemberId: null,
        createdAt: new Date(),
        discharges: [{ id: 'd-1', wasteTypeId: 'wt-1', quantity: 10 }],
      });
      const service = makeService({ recordResultUpsert });

      const result = await service.recordResult('ss-1', 'org-1', 'user-1', {
        executionResult: 'PARCIAL',
        servicesAttendedCount: 2,
        discharges: [{ wasteTypeId: 'wt-1', quantity: 10 }],
      });

      expect(recordResultUpsert).toHaveBeenCalledWith({
        organizationId: 'org-1',
        scheduledServiceId: 'ss-1',
        executionResult: 'PARCIAL',
        servicesAttendedCount: 2,
        discharges: [{ wasteTypeId: 'wt-1', quantity: 10 }],
        recordedByUserId: 'user-1',
      });
      expect(result.executionResult).toBe('PARCIAL');
    });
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

    it.each(['PENDIENTE_INGRESO', 'EJECUTADO'])(
      'throws ConflictException and keeps the service when it is %s',
      async (status) => {
        const findById = jest.fn().mockResolvedValue({
          id: 'ss-1',
          organizationId: 'org-1',
          sourceType: 'AD_HOC',
          status,
        });
        const deleteById = jest.fn();
        const service = makeService({ findById, deleteById });

        await expect(
          service.cancelAdHoc('ss-1', 'org-1'),
        ).rejects.toBeInstanceOf(ConflictException);
        expect(deleteById).not.toHaveBeenCalled();
      },
    );
  });

  describe('updateStatus', () => {
    it('throws NotFoundException when the service belongs to another organization', async () => {
      const findById = jest.fn().mockResolvedValue({
        id: 'ss-1',
        organizationId: 'org-2',
        status: 'PROGRAMADO',
      });
      const service = makeService({ findById });

      await expect(
        service.updateStatus('ss-1', 'org-1', 'EJECUTADO'),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('marks the service as executed with a completion date', async () => {
      const findById = jest.fn().mockResolvedValue({
        id: 'ss-1',
        organizationId: 'org-1',
        status: 'PROGRAMADO',
        completedAt: null,
      });
      const updateStatus = jest.fn().mockResolvedValue({ id: 'ss-1' });
      const service = makeService({ findById, updateStatus });

      await service.updateStatus('ss-1', 'org-1', 'EJECUTADO');

      expect(updateStatus).toHaveBeenCalledWith(
        'ss-1',
        'EJECUTADO',
        expect.any(Date),
      );
    });

    it('rejects PENDIENTE_INGRESO as a manual target status', async () => {
      const findById = jest.fn().mockResolvedValue({
        id: 'ss-1',
        organizationId: 'org-1',
        status: 'RECOLECTANDO',
      });
      const updateStatus = jest.fn();
      const service = makeService({ findById, updateStatus });

      await expect(
        service.updateStatus('ss-1', 'org-1', 'PENDIENTE_INGRESO'),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(updateStatus).not.toHaveBeenCalled();
    });

    it.each(['PROGRAMADO', 'EJECUTADO', 'CANCELADO'] as const)(
      'rejects moving a service pending scale entry to %s',
      async (status) => {
        const findById = jest.fn().mockResolvedValue({
          id: 'ss-1',
          organizationId: 'org-1',
          status: 'PENDIENTE_INGRESO',
          completedAt: new Date(),
        });
        const updateStatus = jest.fn();
        const service = makeService({ findById, updateStatus });

        await expect(
          service.updateStatus('ss-1', 'org-1', status),
        ).rejects.toBeInstanceOf(ConflictException);
        expect(updateStatus).not.toHaveBeenCalled();
      },
    );
    it.each(['EN_RUTA', 'RECOLECTANDO'] as const)(
      'rejects a manual EJECUTADO from %s when the vehicle requires weighing',
      async (current) => {
        const findById = jest.fn().mockResolvedValue({
          id: 'ss-1',
          organizationId: 'org-1',
          status: current,
          completedAt: null,
        });
        const updateStatus = jest.fn();
        const findOne = jest
          .fn()
          .mockResolvedValue({ id: 'veh-1', requiresWeighing: true });
        const service = makeService({
          findById,
          updateStatus,
          findOne,
        });

        await expect(
          service.updateStatus('ss-1', 'org-1', 'EJECUTADO'),
        ).rejects.toBeInstanceOf(ConflictException);
        expect(updateStatus).not.toHaveBeenCalled();
      },
    );

    it.each(['PROGRAMADO', 'CONFIRMADO'] as const)(
      'allows a manual EJECUTADO from %s when the vehicle requires weighing',
      async (current) => {
        const findById = jest.fn().mockResolvedValue({
          id: 'ss-1',
          organizationId: 'org-1',
          status: current,
          completedAt: null,
        });
        const updateStatus = jest.fn().mockResolvedValue({ id: 'ss-1' });
        const findOne = jest
          .fn()
          .mockResolvedValue({ id: 'veh-1', requiresWeighing: true });
        const service = makeService({
          findById,
          updateStatus,
          findOne,
        });

        await service.updateStatus('ss-1', 'org-1', 'EJECUTADO');

        expect(updateStatus).toHaveBeenCalledWith(
          'ss-1',
          'EJECUTADO',
          expect.any(Date),
        );
      },
    );

    it('keeps the manual EJECUTADO from RECOLECTANDO when the vehicle does not require weighing', async () => {
      const findById = jest.fn().mockResolvedValue({
        id: 'ss-1',
        organizationId: 'org-1',
        status: 'RECOLECTANDO',
        completedAt: null,
      });
      const updateStatus = jest.fn().mockResolvedValue({ id: 'ss-1' });
      const findOne = jest
        .fn()
        .mockResolvedValue({ id: 'veh-1', requiresWeighing: false });
      const service = makeService({
        findById,
        updateStatus,
        findOne,
      });

      await service.updateStatus('ss-1', 'org-1', 'EJECUTADO');

      expect(updateStatus).toHaveBeenCalledWith(
        'ss-1',
        'EJECUTADO',
        expect.any(Date),
      );
    });

    it.each(['PROGRAMADO', 'CANCELADO', 'EN_RUTA'] as const)(
      'rejects moving a service that already entered the scale to %s',
      async (status) => {
        const findById = jest.fn().mockResolvedValue({
          id: 'ss-1',
          organizationId: 'org-1',
          status: 'EJECUTADO',
          completedAt: new Date(),
        });
        const updateStatus = jest.fn();
        const service = makeService({
          findById,
          updateStatus,
          hasDisposalTripEntry: jest.fn().mockResolvedValue(true),
        });

        await expect(
          service.updateStatus('ss-1', 'org-1', status),
        ).rejects.toBeInstanceOf(ConflictException);
        expect(updateStatus).not.toHaveBeenCalled();
      },
    );
  });

  describe('update', () => {
    const findExisting = (extra: Record<string, unknown> = {}) =>
      jest.fn().mockResolvedValue({ ...existingService, ...extra });

    it('throws NotFoundException when the service belongs to another organization', async () => {
      const service = makeService({
        findById: findExisting({ organizationId: 'org-2' }),
      });

      await expect(
        service.update('ss-1', 'org-1', { label: 'Nuevo' }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it.each([
      'EN_RUTA',
      'RECOLECTANDO',
      'PENDIENTE_INGRESO',
      'EJECUTADO',
      'CANCELADO',
    ])('rejects editing a service in %s', async (status) => {
      const updateService = jest.fn();
      const service = makeService({
        findById: findExisting({ status }),
        updateService,
      });

      await expect(
        service.update('ss-1', 'org-1', { label: 'Nuevo' }),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(updateService).not.toHaveBeenCalled();
    });

    it.each(['serviceDate', 'clientId'] as const)(
      'rejects %s on fixed route services',
      async (field) => {
        const service = makeService({
          findById: findExisting({
            sourceType: 'FIXED_ROUTE',
            externalRequestId: null,
          }),
        });
        const dto =
          field === 'serviceDate'
            ? { serviceDate: '2026-08-28' }
            : { clientId: 'client-2' };

        await expect(
          service.update('ss-1', 'org-1', dto),
        ).rejects.toBeInstanceOf(BadRequestException);
      },
    );

    it.each([
      { clientId: 'client-2' },
      { label: 'Otro' },
      { estimatedLoad: 5 },
    ])('rejects %j on services linked to a waste request', async (dto) => {
      const service = makeService({
        findById: findExisting({ externalRequestId: 'wr-1' }),
      });

      await expect(service.update('ss-1', 'org-1', dto)).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it('allows every field on native ad hoc services', async () => {
      const updateService = jest
        .fn()
        .mockImplementation((id: string) =>
          Promise.resolve({ ...existingService, id, crew: [] }),
        );
      const service = makeService({
        findById: findExisting(),
        updateService,
      });

      await service.update('ss-1', 'org-1', {
        clientId: 'client-2',
        label: 'Otro',
        estimatedLoad: 5,
        serviceDate: '2026-08-28',
      });

      expect(updateService).toHaveBeenCalledWith(
        'ss-1',
        expect.objectContaining({
          clientId: 'client-2',
          label: 'Otro',
          estimatedLoad: 5,
        }),
      );
    });

    it('rejects a pickup time without duration', async () => {
      const service = makeService({
        findById: findExisting({ pickupTime: null, durationMinutes: null }),
      });

      await expect(
        service.update('ss-1', 'org-1', { pickupTime: '10:00' }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('excludes the service itself when checking time conflicts', async () => {
      const findTimeConflict = jest.fn().mockResolvedValue(null);
      const service = makeService({
        findById: findExisting(),
        findTimeConflict,
      });

      await service.update('ss-1', 'org-1', { pickupTime: '10:00' });

      expect(findTimeConflict).toHaveBeenCalledWith(
        'org-1',
        'veh-1',
        '2026-08-27',
        '10:00',
        60,
        undefined,
        'ss-1',
      );
    });

    it('throws ConflictException on time conflicts without saving', async () => {
      const updateService = jest.fn();
      const service = makeService({
        findById: findExisting(),
        updateService,
        findTimeConflict: jest.fn().mockResolvedValue({
          id: 'ss-2',
          label: 'Otro',
          pickupTime: '10:00',
          durationMinutes: 30,
        }),
      });

      await expect(
        service.update('ss-1', 'org-1', { pickupTime: '10:00' }),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(updateService).not.toHaveBeenCalled();
    });

    it('does not check conflicts nor notify when only non operational fields change', async () => {
      const findTimeConflict = jest.fn();
      const notify = jest.fn();
      const onServiceUpdated = jest.fn();
      const service = makeService({
        findById: findExisting(),
        findTimeConflict,
        notify,
        onServiceUpdated,
      });

      const result = await service.update('ss-1', 'org-1', {
        label: 'Otro',
        notificationEmail: 'a@b.co',
      });

      expect(findTimeConflict).not.toHaveBeenCalled();
      expect(notify).not.toHaveBeenCalled();
      expect(onServiceUpdated).not.toHaveBeenCalled();
      expect(result.notification.notified).toBe(0);
    });

    it('notifies modification and syncs the request when the schedule changes', async () => {
      const notify = jest.fn().mockResolvedValue({
        notified: 1,
        failed: 0,
        skipped: [],
        recipients: [],
      });
      const onServiceUpdated = jest.fn().mockResolvedValue(undefined);
      const service = makeService({
        findById: findExisting(),
        notify,
        onServiceUpdated,
        findActiveByVehicleId: jest
          .fn()
          .mockResolvedValue([{ driverId: 'drv-1' }]),
      });

      await service.update('ss-1', 'org-1', { pickupTime: '11:00' });

      expect(notify).toHaveBeenCalledTimes(1);
      expect(notifyCalls(notify)[0][2]).toMatchObject({
        change: 'MODIFICACION',
      });
      expect(onServiceUpdated).toHaveBeenCalledWith(
        expect.objectContaining({
          serviceId: 'ss-1',
          pickupTime: '11:00',
        }),
      );
    });

    it('notifies the previous driver of the unassignment when the driver changes', async () => {
      const notify = jest.fn().mockResolvedValue({
        notified: 0,
        failed: 0,
        skipped: [],
        recipients: [],
      });
      const findDriverOne = jest.fn().mockImplementation((id: string) =>
        Promise.resolve({
          id,
          name: id === 'drv-1' ? 'Juan' : 'Ana',
          email: id === 'drv-1' ? 'juan@example.com' : 'ana@example.com',
        }),
      );
      const service = makeService({
        findById: findExisting(),
        notify,
        findDriverOne,
      });

      await service.update('ss-1', 'org-1', { driverId: 'drv-2' });

      const changes = notifyCalls(notify).map((call) => call[2].change);
      expect(changes).toEqual(['MODIFICACION', 'DESASIGNACION']);
      expect(notifyCalls(notify)[1][0]).toEqual([
        expect.objectContaining({ email: 'juan@example.com' }),
      ]);
    });

    it('keeps the edit when the request sync fails', async () => {
      const service = makeService({
        findById: findExisting(),
        onServiceUpdated: jest.fn().mockRejectedValue(new Error('boom')),
      });

      await expect(
        service.update('ss-1', 'org-1', { pickupTime: '11:00' }),
      ).resolves.toBeDefined();
    });

    it('maps a locked write to ConflictException', async () => {
      const service = makeService({
        findById: findExisting(),
        updateService: jest
          .fn()
          .mockRejectedValue(new ScheduledServiceLockedError()),
      });

      await expect(
        service.update('ss-1', 'org-1', { label: 'Otro' }),
      ).rejects.toBeInstanceOf(ConflictException);
    });
  });
});
