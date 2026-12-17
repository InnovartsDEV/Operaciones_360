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
  FixedRouteRescheduleConflictError,
  FixedRouteStopOccupiedError,
  ScheduledServiceHasResultError,
  ScheduledServiceLockedError,
  ScheduledServiceStaleError,
  type ScheduledServiceRepositoryPort,
} from '../../fixed-routes/domain/ports/scheduled-service.repository.port';
import type {
  RecordScheduledServiceResultInput,
  ScheduledServiceResultRepositoryPort,
} from '../../fixed-routes/domain/ports/scheduled-service-result.repository.port';
import type { ClientDirectoryPort } from '../../domain/ports/client-directory.port';
import type { ClientWasteTypesPort } from '../../domain/ports/client-waste-types.port';
import type { SchedulingNotificationPort } from '../../domain/ports/scheduling-notification.port';
import type { AssignmentNotificationsService } from '../../notifications/application/assignment-notifications.service';
import type { ScheduledServiceChangePort } from '../../domain/ports/scheduled-service-change.port';
import type { ServiceCompletionPort } from '../../domain/ports/service-completion.port';
import type { PrismaService } from '../../../platform/prisma/prisma.service';
import { invalidateOrganizationModules } from '../../../../lib/organization-modules';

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
  label: 'Puntual',
  estimatedLoad: 10,
  serviceNumber: 'SVC-1',
  externalRequestId: null,
  crew: [],
  wasteTypes: [],
};

function makeService(overrides: {
  findOne?: jest.Mock;
  findTimeConflict?: jest.Mock;
  createAdHoc?: jest.Mock;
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
  findAllowedWasteTypes?: jest.Mock;
  modules?: string[];
  onServicesCompleted?: jest.Mock;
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
    createAdHoc:
      overrides.createAdHoc ??
      jest.fn().mockImplementation((data) =>
        Promise.resolve({
          id: 'ss-new',
          sourceType: 'AD_HOC',
          wasteTypes: [],
          ...data,
        }),
      ),
    deleteByExternalRequestId:
      overrides.deleteByExternalRequestId ??
      jest.fn().mockResolvedValue(undefined),
    findByExternalRequestId: jest.fn(),
    findByDate: jest.fn(),
    findByVehicleAndDate: jest.fn(),
    upsert: jest.fn(),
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
    {
      findAllowedWasteTypes:
        overrides.findAllowedWasteTypes ?? jest.fn().mockResolvedValue([]),
      describeRejection: jest.fn().mockResolvedValue({
        clientName: 'Cliente',
        wasteTypeName: 'Residuo',
        blockedAsOrdinary: false,
      }),
    } as unknown as ClientWasteTypesPort,
    assignmentNotifications,
    {
      organizationModule: {
        findMany: jest.fn().mockResolvedValue(
          (overrides.modules ?? ['TMS_CORE', 'WEIGHING']).map((module) => ({
            module,
          })),
        ),
      },
    } as unknown as PrismaService,
    notificationPort,
    {
      onServiceUpdated:
        overrides.onServiceUpdated ?? jest.fn().mockResolvedValue(undefined),
    } as unknown as ScheduledServiceChangePort,
    {
      onServicesCompleted:
        overrides.onServicesCompleted ?? jest.fn().mockResolvedValue(undefined),
    } as unknown as ServiceCompletionPort,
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
  driverName: 'Juan',
  label: 'RCH-00001',
  estimatedLoad: 10,
  priority: 'MEDIA' as const,
  wasteTypeIds: [] as string[],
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
      }),
    });

    await expect(service.scheduleAdHoc(baseInput)).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('upserts the ad-hoc scheduled service when there is no conflict', async () => {
    const createAdHoc = jest.fn().mockResolvedValue({
      id: 'ss-1',
      sourceType: 'AD_HOC',
      externalRequestId: 'wr-1',
      crew: [],
      wasteTypes: [],
    });
    const service = makeService({ createAdHoc });

    const result = await service.scheduleAdHoc(baseInput);

    expect(createAdHoc).toHaveBeenCalledWith({
      organizationId: 'org-1',
      vehicleId: 'veh-1',
      clientId: 'client-1',
      serviceDate: new Date('2026-08-27'),
      pickupTime: '09:00',
      driverId: null,
      driverName: 'Juan',
      label: 'RCH-00001',
      estimatedLoad: 10,
      notificationEmail: null,
      externalRequestId: 'wr-1',
      priority: 'MEDIA',
      crew: [],
      wasteTypeIds: [],
    });
    expect(result.service.id).toBe('ss-1');
  });

  describe('driver resolution from vehicle assignments', () => {
    const withoutDriver = { ...baseInput, driverName: null };

    it('persists the single active assigned driver when none is given', async () => {
      const createAdHoc = jest.fn().mockImplementation((data) =>
        Promise.resolve({
          id: 'ss-new',
          sourceType: 'AD_HOC',
          wasteTypes: [],
          ...data,
        }),
      );
      const service = makeService({
        createAdHoc,
        findActiveByVehicleId: jest
          .fn()
          .mockResolvedValue([{ driverId: 'drv-9' }]),
        findDriverOne: jest
          .fn()
          .mockResolvedValue({ id: 'drv-9', name: 'Ana', email: 'a@x.co' }),
      });

      await service.scheduleAdHoc(withoutDriver);

      expect(createAdHoc).toHaveBeenCalledWith(
        expect.objectContaining({ driverId: 'drv-9', driverName: 'Ana' }),
      );
    });

    it('leaves the driver empty when the vehicle has several active drivers', async () => {
      const createAdHoc = jest.fn().mockImplementation((data) =>
        Promise.resolve({
          id: 'ss-new',
          sourceType: 'AD_HOC',
          wasteTypes: [],
          ...data,
        }),
      );
      const service = makeService({
        createAdHoc,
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

      expect(createAdHoc).toHaveBeenCalledWith(
        expect.objectContaining({ driverId: null, driverName: null }),
      );
    });

    it('links the driver id when the typed name matches exactly one active driver', async () => {
      const createAdHoc = jest.fn().mockImplementation((data) =>
        Promise.resolve({
          id: 'ss-new',
          sourceType: 'AD_HOC',
          wasteTypes: [],
          ...data,
        }),
      );
      const service = makeService({
        createAdHoc,
        findAllDrivers: jest.fn().mockResolvedValue([
          { id: 'drv-7', name: 'juan ', isActive: true, deletedAt: null },
          { id: 'drv-8', name: 'Pedro', isActive: true, deletedAt: null },
        ]),
      });

      await service.scheduleAdHoc(baseInput);

      expect(createAdHoc).toHaveBeenCalledWith(
        expect.objectContaining({ driverId: 'drv-7', driverName: 'Juan' }),
      );
    });

    it('leaves the driver id empty when the typed name is ambiguous or inactive', async () => {
      const createAdHoc = jest.fn().mockImplementation((data) =>
        Promise.resolve({
          id: 'ss-new',
          sourceType: 'AD_HOC',
          wasteTypes: [],
          ...data,
        }),
      );
      const service = makeService({
        createAdHoc,
        findAllDrivers: jest.fn().mockResolvedValue([
          { id: 'drv-7', name: 'Juan', isActive: true, deletedAt: null },
          { id: 'drv-9', name: 'Juan', isActive: true, deletedAt: null },
          { id: 'drv-10', name: 'Juan', isActive: false, deletedAt: null },
        ]),
      });

      await service.scheduleAdHoc(baseInput);

      expect(createAdHoc).toHaveBeenCalledWith(
        expect.objectContaining({ driverId: null, driverName: 'Juan' }),
      );
    });

    it('keeps the typed driver name and ignores assignments when a name is provided', async () => {
      const createAdHoc = jest.fn().mockImplementation((data) =>
        Promise.resolve({
          id: 'ss-new',
          sourceType: 'AD_HOC',
          wasteTypes: [],
          ...data,
        }),
      );
      const service = makeService({
        createAdHoc,
        findActiveByVehicleId: jest
          .fn()
          .mockResolvedValue([{ driverId: 'drv-9' }]),
        findDriverOne: jest
          .fn()
          .mockResolvedValue({ id: 'drv-9', name: 'Ana', email: 'a@x.co' }),
      });

      await service.scheduleAdHoc(baseInput);

      expect(createAdHoc).toHaveBeenCalledWith(
        expect.objectContaining({ driverId: null, driverName: 'Juan' }),
      );
    });
  });

  it('throws ConflictException and does not notify when the service was already collected', async () => {
    const createAdHoc = jest
      .fn()
      .mockRejectedValue(new ScheduledServiceLockedError());
    const notify = jest.fn();
    const service = makeService({ createAdHoc, notify });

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

  it('checks conflicts against every other service, including the same request', async () => {
    const findTimeConflict = jest.fn().mockResolvedValue(null);
    const service = makeService({ findTimeConflict });

    await service.scheduleAdHoc(baseInput);

    expect(findTimeConflict).toHaveBeenCalledWith(
      'org-1',
      'veh-1',
      '2026-08-27',
      '09:00',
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

    describe('without the WEIGHING module', () => {
      const ORG = 'org-sin-bascula';

      beforeEach(() => invalidateOrganizationModules(ORG));

      it.each(['EN_RUTA', 'RECOLECTANDO', 'PENDIENTE_INGRESO'] as const)(
        'completes a service in %s and notifies its order',
        async (from) => {
          const findById = jest.fn().mockResolvedValue({
            id: 'ss-1',
            organizationId: ORG,
            status: from,
            completedAt: null,
            externalRequestId: 'req-1',
          });
          const updateStatus = jest.fn().mockResolvedValue({
            id: 'ss-1',
            organizationId: ORG,
            status: 'EJECUTADO',
            externalRequestId: 'req-1',
          });
          const onServicesCompleted = jest.fn().mockResolvedValue(undefined);
          const service = makeService({
            findById,
            updateStatus,
            onServicesCompleted,
            modules: ['TMS_CORE'],
          });

          await service.updateStatus('ss-1', ORG, 'EJECUTADO');

          expect(updateStatus).toHaveBeenCalledWith(
            'ss-1',
            'EJECUTADO',
            expect.any(Date),
          );
          expect(onServicesCompleted).toHaveBeenCalledWith({
            organizationId: ORG,
            serviceIds: ['ss-1'],
            tripId: null,
            ticketNumber: null,
            reason: 'CIERRE_MANUAL',
          });
        },
      );

      it('does not notify the order for a service without one', async () => {
        const findById = jest.fn().mockResolvedValue({
          id: 'ss-1',
          organizationId: ORG,
          status: 'EN_RUTA',
          completedAt: null,
          externalRequestId: null,
        });
        const updateStatus = jest.fn().mockResolvedValue({
          id: 'ss-1',
          organizationId: ORG,
          status: 'EJECUTADO',
          externalRequestId: null,
        });
        const onServicesCompleted = jest.fn();
        const service = makeService({
          findById,
          updateStatus,
          onServicesCompleted,
          modules: ['TMS_CORE'],
        });

        await service.updateStatus('ss-1', ORG, 'EJECUTADO');

        expect(updateStatus).toHaveBeenCalled();
        expect(onServicesCompleted).not.toHaveBeenCalled();
      });

      it('still rejects PENDIENTE_INGRESO as a manual target', async () => {
        const findById = jest.fn().mockResolvedValue({
          id: 'ss-1',
          organizationId: ORG,
          status: 'EN_RUTA',
        });
        const updateStatus = jest.fn();
        const service = makeService({
          findById,
          updateStatus,
          modules: ['TMS_CORE'],
        });

        await expect(
          service.updateStatus('ss-1', ORG, 'PENDIENTE_INGRESO'),
        ).rejects.toBeInstanceOf(BadRequestException);
        expect(updateStatus).not.toHaveBeenCalled();
      });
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
        const findOne = jest.fn().mockResolvedValue({
          id: 'veh-1',
          requiresExitWeighing: true,
          tareWeight: null,
        });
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
        const findOne = jest.fn().mockResolvedValue({
          id: 'veh-1',
          requiresExitWeighing: true,
          tareWeight: null,
        });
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

    it('rejects the manual EJECUTADO from RECOLECTANDO even when the vehicle does not require exit weighing', async () => {
      const findById = jest.fn().mockResolvedValue({
        id: 'ss-1',
        organizationId: 'org-1',
        status: 'RECOLECTANDO',
        completedAt: null,
      });
      const updateStatus = jest.fn().mockResolvedValue({ id: 'ss-1' });
      const findOne = jest.fn().mockResolvedValue({
        id: 'veh-1',
        requiresExitWeighing: false,
        tareWeight: 12340,
      });
      const service = makeService({
        findById,
        updateStatus,
        findOne,
      });

      await expect(
        service.updateStatus('ss-1', 'org-1', 'EJECUTADO'),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(updateStatus).not.toHaveBeenCalled();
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

    it('rejects clientId on fixed route services', async () => {
      const service = makeService({
        findById: findExisting({
          sourceType: 'FIXED_ROUTE',
          externalRequestId: null,
        }),
      });

      await expect(
        service.update('ss-1', 'org-1', { clientId: 'client-2' }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    describe('fixed route reschedule', () => {
      const fixedRoute = {
        sourceType: 'FIXED_ROUTE',
        externalRequestId: null,
        fixedRouteId: 'route-1',
        fixedRouteStopId: 'stop-1',
        pickupTime: null,
      };

      const echoFixedRouteUpdate = (
        id: string,
        data: Record<string, unknown>,
      ) =>
        Promise.resolve({
          ...existingService,
          ...fixedRoute,
          id,
          ...Object.fromEntries(
            Object.entries(data).filter(([, value]) => value !== undefined),
          ),
          crew: [],
        });

      beforeEach(() => {
        jest.useFakeTimers({
          doNotFake: [
            'nextTick',
            'setImmediate',
            'setTimeout',
            'setInterval',
            'queueMicrotask',
          ],
        });
        jest.setSystemTime(new Date('2026-08-26T15:00:00.000Z'));
      });

      afterEach(() => {
        jest.useRealTimers();
      });

      it('moves the same service and asks the repository to exclude the original day', async () => {
        const updateService = jest
          .fn()
          .mockImplementation(echoFixedRouteUpdate);
        const service = makeService({
          findById: findExisting(fixedRoute),
          updateService,
        });

        await service.update('ss-1', 'org-1', { serviceDate: '2026-08-29' });

        expect(updateService).toHaveBeenCalledWith(
          'ss-1',
          expect.objectContaining({
            serviceDate: new Date('2026-08-29T00:00:00.000Z'),
          }),
          {
            organizationId: 'org-1',
            fixedRouteStopId: 'stop-1',
            fromDate: new Date('2026-08-27T00:00:00.000Z'),
            toDate: new Date('2026-08-29T00:00:00.000Z'),
            reason: 'Reprogramado al 29/08/2026',
          },
        );
      });

      it('accepts today as the new date', async () => {
        const updateService = jest.fn().mockResolvedValue({
          ...existingService,
          ...fixedRoute,
          serviceDate: new Date('2026-08-26T00:00:00.000Z'),
        });
        const service = makeService({
          findById: findExisting(fixedRoute),
          updateService,
        });

        await service.update('ss-1', 'org-1', { serviceDate: '2026-08-26' });

        expect(updateService).toHaveBeenCalledTimes(1);
      });

      it('moves an overdue service to today and excludes its past day', async () => {
        const updateService = jest
          .fn()
          .mockImplementation(echoFixedRouteUpdate);
        const service = makeService({
          findById: findExisting({
            ...fixedRoute,
            serviceDate: new Date('2026-08-20T00:00:00.000Z'),
          }),
          updateService,
        });

        await service.update('ss-1', 'org-1', { serviceDate: '2026-08-26' });

        expect(updateService).toHaveBeenCalledWith(
          'ss-1',
          expect.objectContaining({
            serviceDate: new Date('2026-08-26T00:00:00.000Z'),
          }),
          expect.objectContaining({
            fromDate: new Date('2026-08-20T00:00:00.000Z'),
            toDate: new Date('2026-08-26T00:00:00.000Z'),
          }),
        );
      });

      it.each([
        ['a past date', '2026-08-25'],
        ['the current date', '2026-08-27'],
      ])('rejects %s without saving', async (_label, serviceDate) => {
        const updateService = jest.fn();
        const service = makeService({
          findById: findExisting(fixedRoute),
          updateService,
        });

        await expect(
          service.update('ss-1', 'org-1', { serviceDate }),
        ).rejects.toBeInstanceOf(BadRequestException);
        expect(updateService).not.toHaveBeenCalled();
      });

      it('maps a clash with the route to ConflictException naming the date', async () => {
        const service = makeService({
          findById: findExisting(fixedRoute),
          updateService: jest
            .fn()
            .mockRejectedValue(new FixedRouteRescheduleConflictError()),
        });

        await expect(
          service.update('ss-1', 'org-1', { serviceDate: '2026-08-31' }),
        ).rejects.toThrow(
          'La ruta ya tiene programada esta parada el 31/08/2026. Exclúyela primero para mover este servicio.',
        );
      });

      it('maps another service on the stop to ConflictException naming it', async () => {
        const service = makeService({
          findById: findExisting(fixedRoute),
          updateService: jest
            .fn()
            .mockRejectedValue(new FixedRouteStopOccupiedError('SRV-000021')),
        });

        await expect(
          service.update('ss-1', 'org-1', { serviceDate: '2026-08-31' }),
        ).rejects.toThrow(
          'Ya hay otro servicio de esta parada el 31/08/2026 (SRV-000021). Muévelo o exclúyelo primero.',
        );
      });

      it('maps a stale service to ConflictException asking to reload', async () => {
        const service = makeService({
          findById: findExisting(fixedRoute),
          updateService: jest
            .fn()
            .mockRejectedValue(new ScheduledServiceStaleError()),
        });

        const promise = service.update('ss-1', 'org-1', {
          serviceDate: '2026-08-31',
        });

        await expect(promise).rejects.toBeInstanceOf(ConflictException);
        await expect(promise).rejects.toThrow(
          'El servicio cambió mientras lo editabas. Recarga e intenta de nuevo.',
        );
      });

      it('maps a service that already has a result to ConflictException', async () => {
        const service = makeService({
          findById: findExisting(fixedRoute),
          updateService: jest
            .fn()
            .mockRejectedValue(new ScheduledServiceHasResultError()),
        });

        const promise = service.update('ss-1', 'org-1', {
          serviceDate: '2026-08-31',
        });

        await expect(promise).rejects.toBeInstanceOf(ConflictException);
        await expect(promise).rejects.toThrow(
          'No se puede mover un servicio que ya tiene la recolección registrada.',
        );
      });

      it('rejects a vehicle time clash on the new date without saving', async () => {
        const updateService = jest.fn();
        const findTimeConflict = jest.fn().mockResolvedValue({
          id: 'ss-2',
          label: 'Otro',
          pickupTime: '10:00',
        });
        const service = makeService({
          findById: findExisting({
            ...fixedRoute,
            pickupTime: '10:00',
          }),
          updateService,
          findTimeConflict,
        });

        await expect(
          service.update('ss-1', 'org-1', { serviceDate: '2026-08-29' }),
        ).rejects.toBeInstanceOf(ConflictException);
        expect(findTimeConflict).toHaveBeenCalledWith(
          'org-1',
          'veh-1',
          '2026-08-29',
          '10:00',
          'ss-1',
        );
        expect(updateService).not.toHaveBeenCalled();
      });

      it('notifies the modification with the new date', async () => {
        const notify = jest.fn().mockResolvedValue({
          notified: 1,
          failed: 0,
          skipped: [],
          recipients: [],
        });
        const service = makeService({
          findById: findExisting(fixedRoute),
          updateService: jest.fn().mockImplementation(echoFixedRouteUpdate),
          notify,
          findActiveByVehicleId: jest
            .fn()
            .mockResolvedValue([{ driverId: 'drv-1' }]),
        });

        await service.update('ss-1', 'org-1', { serviceDate: '2026-08-29' });

        expect(notifyCalls(notify)[0][2]).toMatchObject({
          change: 'MODIFICACION',
          serviceDate: new Date('2026-08-29T00:00:00.000Z'),
        });
      });

      it('does not reschedule when the date is not sent', async () => {
        const updateService = jest.fn().mockResolvedValue({
          ...existingService,
          ...fixedRoute,
        });
        const service = makeService({
          findById: findExisting(fixedRoute),
          updateService,
        });

        await service.update('ss-1', 'org-1', { label: 'Otro' });

        expect(updateService).toHaveBeenCalledWith(
          'ss-1',
          expect.anything(),
          undefined,
        );
      });
    });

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
        undefined,
      );
    });

    it('names the clashing pickup time in the conflict message', async () => {
      const service = makeService({
        findById: findExisting(),
        findTimeConflict: jest.fn().mockResolvedValue({
          id: 'ss-2',
          label: 'Otro',
          pickupTime: '10:00',
        }),
      });

      await expect(
        service.update('ss-1', 'org-1', { pickupTime: '10:00' }),
      ).rejects.toThrow(
        'El vehículo ya tiene la recolección Otro programada a las 10:00. Elige otra hora o vehículo.',
      );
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

  describe('waste types', () => {
    const native = {
      ...baseInput,
      externalRequestId: null,
    };
    const allowed = [
      { id: 'wt-1', name: 'Aceites' },
      { id: 'wt-2', name: 'Lodos' },
    ];
    const findAllowed = () => jest.fn().mockResolvedValue(allowed);

    it('accepts allowed waste types and persists them', async () => {
      const createAdHoc = jest.fn().mockImplementation((data) =>
        Promise.resolve({
          id: 'ss-new',
          sourceType: 'AD_HOC',
          crew: [],
          wasteTypes: [],
          ...data,
        }),
      );
      const findAllowedWasteTypes = findAllowed();
      const service = makeService({ createAdHoc, findAllowedWasteTypes });

      await service.scheduleAdHoc({
        ...native,
        wasteTypeIds: ['wt-1', 'wt-2'],
      });

      expect(findAllowedWasteTypes).toHaveBeenCalledWith(
        'org-1',
        'client-1',
        '2026-08-27',
      );
      expect(createAdHoc).toHaveBeenCalledWith(
        expect.objectContaining({ wasteTypeIds: ['wt-1', 'wt-2'] }),
      );
    });

    it('rejects a waste type that is not allowed for the client', async () => {
      const createAdHoc = jest.fn();
      const service = makeService({
        createAdHoc,
        findAllowedWasteTypes: findAllowed(),
      });

      await expect(
        service.scheduleAdHoc({ ...native, wasteTypeIds: ['wt-9'] }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(createAdHoc).not.toHaveBeenCalled();
    });

    it('rejects duplicated waste types', async () => {
      const service = makeService({ findAllowedWasteTypes: findAllowed() });

      await expect(
        service.scheduleAdHoc({ ...native, wasteTypeIds: ['wt-1', 'wt-1'] }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('rejects an empty selection', async () => {
      const service = makeService({ findAllowedWasteTypes: findAllowed() });

      await expect(
        service.scheduleAdHoc({ ...native, wasteTypeIds: [] }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('rejects when there is no client', async () => {
      const findAllowedWasteTypes = findAllowed();
      const service = makeService({ findAllowedWasteTypes });

      await expect(
        service.scheduleAdHoc({
          ...native,
          clientId: null,
          wasteTypeIds: ['wt-1'],
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(findAllowedWasteTypes).not.toHaveBeenCalled();
    });

    it('does not validate waste types for services originating from a request', async () => {
      const findAllowedWasteTypes = jest.fn().mockResolvedValue([]);
      const service = makeService({ findAllowedWasteTypes });

      await service.scheduleAdHoc({ ...baseInput, wasteTypeIds: ['wt-9'] });

      expect(findAllowedWasteTypes).not.toHaveBeenCalled();
    });

    it('exposes the allowed options through findClientWasteTypes', async () => {
      const service = makeService({ findAllowedWasteTypes: findAllowed() });

      await expect(
        service.findClientWasteTypes('org-1', 'client-1', '2026-08-27'),
      ).resolves.toEqual(allowed);
    });

    describe('update', () => {
      const findExisting = (extra: Record<string, unknown> = {}) =>
        jest.fn().mockResolvedValue({ ...existingService, ...extra });

      it('replaces the stored waste types with validated ones', async () => {
        const updateService = jest
          .fn()
          .mockImplementation((id: string) =>
            Promise.resolve({ ...existingService, id, crew: [] }),
          );
        const service = makeService({
          findById: findExisting(),
          updateService,
          findAllowedWasteTypes: findAllowed(),
        });

        await service.update('ss-1', 'org-1', { wasteTypeIds: ['wt-2'] });

        expect(updateService).toHaveBeenCalledWith(
          'ss-1',
          expect.objectContaining({ wasteTypeIds: ['wt-2'] }),
          undefined,
        );
      });

      it('rejects invalid waste types on edit', async () => {
        const updateService = jest.fn();
        const service = makeService({
          findById: findExisting(),
          updateService,
          findAllowedWasteTypes: findAllowed(),
        });

        await expect(
          service.update('ss-1', 'org-1', { wasteTypeIds: ['wt-9'] }),
        ).rejects.toBeInstanceOf(BadRequestException);
        expect(updateService).not.toHaveBeenCalled();
      });

      it('blocks waste type edits on request-linked services', async () => {
        const service = makeService({
          findById: findExisting({ externalRequestId: 'wr-1' }),
          findAllowedWasteTypes: findAllowed(),
        });

        await expect(
          service.update('ss-1', 'org-1', { wasteTypeIds: ['wt-1'] }),
        ).rejects.toBeInstanceOf(BadRequestException);
      });

      it('blocks waste type edits on fixed route services', async () => {
        const service = makeService({
          findById: findExisting({
            sourceType: 'FIXED_ROUTE',
            externalRequestId: null,
          }),
          findAllowedWasteTypes: findAllowed(),
        });

        await expect(
          service.update('ss-1', 'org-1', { wasteTypeIds: ['wt-1'] }),
        ).rejects.toBeInstanceOf(BadRequestException);
      });

      it('neither notifies nor syncs the request when only waste types change', async () => {
        const notify = jest.fn();
        const onServiceUpdated = jest.fn();
        const service = makeService({
          findById: findExisting(),
          notify,
          onServiceUpdated,
          findAllowedWasteTypes: findAllowed(),
        });

        await service.update('ss-1', 'org-1', { wasteTypeIds: ['wt-1'] });

        expect(notify).not.toHaveBeenCalled();
        expect(onServiceUpdated).not.toHaveBeenCalled();
      });

      it('rejects a client change when the stored waste types are no longer valid', async () => {
        const updateService = jest.fn();
        const service = makeService({
          findById: findExisting({
            wasteTypes: [{ id: 'wt-1', name: 'Aceites' }],
          }),
          updateService,
          findAllowedWasteTypes: jest.fn().mockResolvedValue([]),
        });

        await expect(
          service.update('ss-1', 'org-1', { clientId: 'client-2' }),
        ).rejects.toBeInstanceOf(BadRequestException);
        expect(updateService).not.toHaveBeenCalled();
      });

      it('rejects a date change when the stored waste types are no longer valid', async () => {
        const service = makeService({
          findById: findExisting({
            wasteTypes: [{ id: 'wt-1', name: 'Aceites' }],
          }),
          findAllowedWasteTypes: jest.fn().mockResolvedValue([]),
        });

        await expect(
          service.update('ss-1', 'org-1', { serviceDate: '2026-09-01' }),
        ).rejects.toBeInstanceOf(BadRequestException);
      });

      it('accepts a client change when the stored waste types stay valid', async () => {
        const service = makeService({
          findById: findExisting({
            wasteTypes: [{ id: 'wt-1', name: 'Aceites' }],
          }),
          findAllowedWasteTypes: findAllowed(),
        });

        await expect(
          service.update('ss-1', 'org-1', { clientId: 'client-2' }),
        ).resolves.toBeDefined();
      });

      it('does not require waste types on a legacy service without them', async () => {
        const findAllowedWasteTypes = jest.fn().mockResolvedValue([]);
        const service = makeService({
          findById: findExisting({ wasteTypes: [] }),
          findAllowedWasteTypes,
        });

        await expect(
          service.update('ss-1', 'org-1', {
            clientId: 'client-2',
            serviceDate: '2026-09-01',
          }),
        ).resolves.toBeDefined();
        expect(findAllowedWasteTypes).not.toHaveBeenCalled();
      });
    });

    it('includes the waste type names in the assignment notice', async () => {
      const notify = jest.fn().mockResolvedValue({
        notified: 0,
        failed: 0,
        skipped: [],
        recipients: [],
      });
      const service = makeService({
        notify,
        createAdHoc: jest.fn().mockResolvedValue({
          id: 'ss-1',
          organizationId: 'org-1',
          vehicleId: 'veh-1',
          sourceType: 'AD_HOC',
          crew: [],
          wasteTypes: [{ id: 'wt-1', name: 'Aceites' }],
        }),
      });

      await service.scheduleAdHoc(baseInput);

      expect(notifyCalls(notify)[0][2]).toMatchObject({
        kind: 'SERVICIO',
        change: 'ASIGNACION',
        wasteTypeNames: ['Aceites'],
      });
    });
  });
});
