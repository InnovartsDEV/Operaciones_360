import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import {
  isScheduledServiceCompleted,
  SCHEDULED_SERVICE_CLIENT_REQUIRED_FOR_WASTE_TYPES_MESSAGE,
  SCHEDULED_SERVICE_FIXED_ROUTE_CLIENT_LOCKED_MESSAGE,
  SCHEDULED_SERVICE_FIXED_ROUTE_NO_WASTE_TYPES_MESSAGE,
  SCHEDULED_SERVICE_HAS_RESULT_MESSAGE,
  SCHEDULED_SERVICE_INVALID_DRIVER_MESSAGE,
  SCHEDULED_SERVICE_INVALID_VEHICLE_MESSAGE,
  SCHEDULED_SERVICE_NOT_EDITABLE_MESSAGE,
  SCHEDULED_SERVICE_REQUEST_FIELDS_LOCKED_MESSAGE,
  SCHEDULED_SERVICE_REQUEST_WASTE_TYPES_LOCKED_MESSAGE,
  SCHEDULED_SERVICE_RESCHEDULE_NO_STOP_MESSAGE,
  SCHEDULED_SERVICE_RESCHEDULE_PAST_DATE_MESSAGE,
  SCHEDULED_SERVICE_RESCHEDULE_SAME_DATE_MESSAGE,
  SCHEDULED_SERVICE_STALE_MESSAGE,
  SCHEDULED_SERVICE_WASTE_TYPES_DUPLICATED_MESSAGE,
  SCHEDULED_SERVICE_WASTE_TYPES_OUTDATED_MESSAGE,
  SCHEDULED_SERVICE_WASTE_TYPES_REQUIRED_MESSAGE,
  scheduledServiceRescheduleReason,
  scheduledServiceRouteConflictMessage,
  scheduledServiceStopOccupiedMessage,
  scheduledServiceTimeConflictMessage,
  type AssignmentNotificationSummary,
  type ScheduledServiceStatus,
  type UpdateScheduledService,
  type VehicleTimeConflict,
} from '@repo/shared';
import { VehiclesService } from '../../vehicles/application/vehicles.service';
import type { Vehicle } from '../../vehicles/domain/entities/vehicle.entity';
import { VehicleAvailabilityService } from '../../availability/application/vehicle-availability.service';
import { VehicleAssignmentsService } from '../../fleets/vehicle-assignments/application/vehicle-assignments.service';
import { DriversService } from '../../fleets/drivers/application/drivers.service';
import type { Driver } from '../../fleets/drivers/domain/entities/driver.entity';
import { parseServiceDate } from '../../fixed-routes/domain/parse-service-date';
import { AssignmentNotificationsService } from '../../notifications/application/assignment-notifications.service';
import {
  crewRecipients,
  driverRecipient,
  emptyNotificationSummary,
  mergeNotificationSummaries,
  type AssignmentRecipient,
} from '../../notifications/domain/recipients';
import {
  FixedRouteRescheduleConflictError,
  FixedRouteStopOccupiedError,
  SCHEDULED_SERVICE_REPOSITORY,
  ScheduledServiceHasResultError,
  ScheduledServiceLockedError,
  ScheduledServiceStaleError,
  type FixedRouteReschedule,
  type ScheduledServiceRepositoryPort,
} from '../../fixed-routes/domain/ports/scheduled-service.repository.port';
import { bogotaTodayDate } from '../../../../common/date/bogota-date';
import {
  assertDriverFleetAllowed,
  assertVehicleFleetAllowed,
} from '../../domain/fleet-owner';
import {
  findWasteEligibilityError,
  plannedWasteTypeIdsOf,
} from '../../domain/waste-eligibility';
import {
  SCHEDULED_SERVICE_CHANGE_PORT,
  type ScheduledServiceChangePort,
} from '../../domain/ports/scheduled-service-change.port';
import {
  SERVICE_COMPLETION_PORT,
  type ServiceCompletionPort,
} from '../../domain/ports/service-completion.port';
import { PrismaService } from '../../../platform/prisma/prisma.service';
import { isModuleEnabled } from '../../../../lib/organization-modules';
import type { CrewMemberInput } from '../../fixed-routes/domain/ports/fixed-route.repository.port';
import {
  SCHEDULED_SERVICE_RESULT_REPOSITORY,
  type ScheduledServiceResultRepositoryPort,
} from '../../fixed-routes/domain/ports/scheduled-service-result.repository.port';
import type {
  ScheduledService,
  ScheduledServicePriority,
} from '../../fixed-routes/domain/entities/scheduled-service.entity';
import type {
  ScheduledServiceExecutionResult,
  ScheduledServiceResult,
} from '../../fixed-routes/domain/entities/scheduled-service-result.entity';
import {
  CLIENT_DIRECTORY_PORT,
  type ClientDirectoryPort,
} from '../../domain/ports/client-directory.port';
import {
  CLIENT_WASTE_TYPES_PORT,
  type ClientWasteTypesPort,
} from '../../domain/ports/client-waste-types.port';
import {
  SCHEDULING_NOTIFICATION_PORT,
  type SchedulingNotificationPort,
} from '../../domain/ports/scheduling-notification.port';

const CREW_NOTIFIED_PRIORITIES: ScheduledServicePriority[] = [
  'ALTA',
  'URGENTE',
];

const EDITABLE_STATUSES: ScheduledServiceStatus[] = [
  'PROGRAMADO',
  'CONFIRMADO',
];

const DRIVER_OPERATED_STATUSES: ScheduledServiceStatus[] = [
  'EN_RUTA',
  'RECOLECTANDO',
];

function timeConflictMessage(conflict: VehicleTimeConflict): string {
  return scheduledServiceTimeConflictMessage(
    conflict.label,
    conflict.pickupTime,
  );
}

function isRequestLinkedService(
  service: ScheduledService,
): service is ScheduledService & { externalRequestId: string } {
  return !!service.externalRequestId;
}

function formatServiceDay(date: Date): string {
  const [year, month, day] = date.toISOString().slice(0, 10).split('-');
  return `${day}/${month}/${year}`;
}

export type ScheduleAdHocInput = {
  organizationId: string;
  externalRequestId: string | null;
  vehicleId: string;
  clientId: string | null;
  serviceDate: string;
  pickupTime: string;
  driverId?: string | null;
  driverName: string | null;
  label: string | null;
  estimatedLoad: number;
  notificationEmail?: string | null;
  priority: ScheduledServicePriority;
  crew?: CrewMemberInput[];
  wasteTypeIds: string[];
};

@Injectable()
export class ScheduledServicesService {
  private readonly logger = new Logger(ScheduledServicesService.name);

  constructor(
    private readonly vehiclesService: VehiclesService,
    private readonly vehicleAvailabilityService: VehicleAvailabilityService,
    private readonly vehicleAssignmentsService: VehicleAssignmentsService,
    private readonly driversService: DriversService,
    @Inject(SCHEDULED_SERVICE_REPOSITORY)
    private readonly scheduledServiceRepository: ScheduledServiceRepositoryPort,
    @Inject(SCHEDULED_SERVICE_RESULT_REPOSITORY)
    private readonly scheduledServiceResultRepository: ScheduledServiceResultRepositoryPort,
    @Inject(CLIENT_DIRECTORY_PORT)
    private readonly clientDirectoryPort: ClientDirectoryPort,
    @Inject(CLIENT_WASTE_TYPES_PORT)
    private readonly clientWasteTypesPort: ClientWasteTypesPort,
    private readonly assignmentNotifications: AssignmentNotificationsService,
    private readonly prisma: PrismaService,
    @Optional()
    @Inject(SCHEDULING_NOTIFICATION_PORT)
    private readonly notificationPort?: SchedulingNotificationPort,
    @Optional()
    @Inject(SCHEDULED_SERVICE_CHANGE_PORT)
    private readonly changePort?: ScheduledServiceChangePort,
    @Optional()
    @Inject(SERVICE_COMPLETION_PORT)
    private readonly serviceCompletion?: ServiceCompletionPort,
  ) {}

  async scheduleAdHoc(input: ScheduleAdHocInput): Promise<{
    service: ScheduledService;
    notification: AssignmentNotificationSummary;
  }> {
    let vehicle: Vehicle;
    try {
      vehicle = await this.vehiclesService.findOne(
        input.vehicleId,
        input.organizationId,
      );
    } catch {
      throw new BadRequestException(SCHEDULED_SERVICE_INVALID_VEHICLE_MESSAGE);
    }

    if (input.externalRequestId === null) {
      await this.validateWasteTypes(
        input.organizationId,
        input.clientId,
        input.serviceDate,
        input.wasteTypeIds,
      );
    }

    let driver: Driver | null = null;
    if (input.driverId) {
      try {
        driver = await this.driversService.findOne(
          input.driverId,
          input.organizationId,
        );
      } catch {
        throw new BadRequestException(SCHEDULED_SERVICE_INVALID_DRIVER_MESSAGE);
      }
    }

    let assignedDriver: Driver | null = null;
    if (!input.driverId && !input.driverName) {
      const assignedDrivers = await this.findAssignedDrivers(
        input.organizationId,
        input.vehicleId,
      );
      if (assignedDrivers.length === 1) assignedDriver = assignedDrivers[0];
    }

    let namedDriverId: string | null = null;
    if (!input.driverId && input.driverName) {
      namedDriverId = await this.findDriverIdByName(
        input.organizationId,
        input.driverName,
      );
    }

    const conflict = await this.vehicleAvailabilityService.findTimeConflict(
      input.organizationId,
      input.vehicleId,
      input.serviceDate,
      input.pickupTime,
    );
    if (conflict) {
      throw new ConflictException(timeConflictMessage(conflict));
    }

    let service: ScheduledService;
    try {
      service = await this.scheduledServiceRepository.createAdHoc({
        organizationId: input.organizationId,
        vehicleId: input.vehicleId,
        clientId: input.clientId,
        serviceDate: parseServiceDate(input.serviceDate),
        pickupTime: input.pickupTime,
        driverId: input.driverId ?? assignedDriver?.id ?? namedDriverId,
        driverName: input.driverName ?? assignedDriver?.name ?? null,
        label: input.label,
        estimatedLoad: input.estimatedLoad,
        notificationEmail: input.notificationEmail ?? null,
        externalRequestId: input.externalRequestId,
        priority: input.priority,
        crew: input.crew ?? [],
        wasteTypeIds: input.wasteTypeIds,
      });
    } catch (error) {
      if (error instanceof ScheduledServiceLockedError) {
        throw new ConflictException(error.message);
      }
      throw error;
    }

    if (CREW_NOTIFIED_PRIORITIES.includes(input.priority)) {
      await this.notifyCrew(service);
    }

    const notification = await this.notifyAssignment(
      service,
      vehicle,
      driver ?? assignedDriver,
    );

    return { service, notification };
  }

  async update(
    id: string,
    organizationId: string,
    dto: UpdateScheduledService,
  ): Promise<{
    service: ScheduledService;
    notification: AssignmentNotificationSummary;
  }> {
    const existing = await this.scheduledServiceRepository.findById(id);
    if (!existing || existing.organizationId !== organizationId) {
      throw new NotFoundException('Servicio no encontrado.');
    }
    if (!EDITABLE_STATUSES.includes(existing.status)) {
      throw new ConflictException(SCHEDULED_SERVICE_NOT_EDITABLE_MESSAGE);
    }

    const isFixedRoute = existing.sourceType === 'FIXED_ROUTE';
    const isRequestLinked =
      existing.sourceType === 'AD_HOC' && isRequestLinkedService(existing);
    if (isFixedRoute && dto.clientId !== undefined) {
      throw new BadRequestException(
        SCHEDULED_SERVICE_FIXED_ROUTE_CLIENT_LOCKED_MESSAGE,
      );
    }
    if (
      isRequestLinked &&
      (dto.clientId !== undefined ||
        dto.label !== undefined ||
        dto.estimatedLoad !== undefined)
    ) {
      throw new BadRequestException(
        SCHEDULED_SERVICE_REQUEST_FIELDS_LOCKED_MESSAGE,
      );
    }

    if (dto.wasteTypeIds !== undefined && (isRequestLinked || isFixedRoute)) {
      throw new BadRequestException(
        isFixedRoute
          ? SCHEDULED_SERVICE_FIXED_ROUTE_NO_WASTE_TYPES_MESSAGE
          : SCHEDULED_SERVICE_REQUEST_WASTE_TYPES_LOCKED_MESSAGE,
      );
    }

    const vehicleId = dto.vehicleId ?? existing.vehicleId;
    const vehicleChanged = vehicleId !== existing.vehicleId;
    let vehicle: Vehicle;
    try {
      vehicle = await this.vehiclesService.findOne(vehicleId, organizationId);
    } catch {
      throw new BadRequestException(SCHEDULED_SERVICE_INVALID_VEHICLE_MESSAGE);
    }

    assertVehicleFleetAllowed(vehicle, [
      dto.clientId !== undefined ? dto.clientId : existing.clientId,
    ]);

    const pickupTime =
      dto.pickupTime !== undefined ? dto.pickupTime : existing.pickupTime;
    const serviceDate = dto.serviceDate
      ? parseServiceDate(dto.serviceDate)
      : existing.serviceDate;
    const dateKey = serviceDate.toISOString().slice(0, 10);
    const dateChanged =
      dateKey !== existing.serviceDate.toISOString().slice(0, 10);
    const timeChanged = pickupTime !== existing.pickupTime;
    const reschedule =
      isFixedRoute && dto.serviceDate !== undefined
        ? this.buildFixedRouteReschedule(existing, serviceDate, dateChanged)
        : undefined;

    const clientId =
      dto.clientId !== undefined ? dto.clientId : existing.clientId;
    const clientChanged = clientId !== existing.clientId;
    const isNativeAdHoc = !isFixedRoute && !isRequestLinked;
    if (isNativeAdHoc) {
      if (dto.wasteTypeIds !== undefined) {
        await this.validateWasteTypes(
          organizationId,
          clientId,
          dateKey,
          dto.wasteTypeIds,
        );
      } else if (
        (clientChanged || dateChanged) &&
        existing.wasteTypes.length > 0
      ) {
        const stillValid = await this.storedWasteTypesAreAllowed(
          organizationId,
          clientId,
          dateKey,
          existing.wasteTypes.map((wasteType) => wasteType.id),
        );
        if (!stillValid) {
          throw new BadRequestException(
            SCHEDULED_SERVICE_WASTE_TYPES_OUTDATED_MESSAGE,
          );
        }
      }
    }

    let driver: Driver | null = null;
    let driverId = existing.driverId;
    let driverName = existing.driverName;
    const driverInput =
      dto.driverId !== undefined || dto.driverName !== undefined;
    if (driverInput || vehicleChanged) {
      if (dto.driverId) {
        try {
          driver = await this.driversService.findOne(
            dto.driverId,
            organizationId,
          );
        } catch {
          throw new BadRequestException(
            SCHEDULED_SERVICE_INVALID_DRIVER_MESSAGE,
          );
        }
        assertDriverFleetAllowed(driver, [clientId]);
        driverId = driver.id;
        driverName = dto.driverName ?? driver.name;
      } else if (dto.driverName) {
        driverId = await this.findDriverIdByName(
          organizationId,
          dto.driverName,
        );
        driverName = dto.driverName;
      } else {
        const assigned = await this.findAssignedDrivers(
          organizationId,
          vehicleId,
        );
        driver = assigned.length === 1 ? assigned[0] : null;
        driverId = driver?.id ?? null;
        driverName = driver?.name ?? null;
      }
    }
    const driverChanged =
      driverId !== existing.driverId || driverName !== existing.driverName;

    if (dateChanged || timeChanged || vehicleChanged) {
      const conflict = await this.vehicleAvailabilityService.findTimeConflict(
        organizationId,
        vehicleId,
        dateKey,
        pickupTime ?? undefined,
        id,
      );
      if (conflict) {
        throw new ConflictException(timeConflictMessage(conflict));
      }
    }

    const previousVehicle = vehicleChanged
      ? await this.vehiclesService
          .findOne(existing.vehicleId, organizationId)
          .catch(() => null)
      : null;

    let service: ScheduledService;
    try {
      service = await this.scheduledServiceRepository.updateService(
        id,
        {
          vehicleId,
          serviceDate,
          pickupTime,
          driverId,
          driverName,
          clientId: dto.clientId,
          label: dto.label,
          estimatedLoad: dto.estimatedLoad,
          notificationEmail: dto.notificationEmail,
          crew: dto.crew,
          wasteTypeIds: dto.wasteTypeIds,
        },
        reschedule,
      );
    } catch (error) {
      if (error instanceof ScheduledServiceLockedError) {
        throw new ConflictException(SCHEDULED_SERVICE_NOT_EDITABLE_MESSAGE);
      }
      if (error instanceof ScheduledServiceStaleError) {
        throw new ConflictException(SCHEDULED_SERVICE_STALE_MESSAGE);
      }
      if (error instanceof ScheduledServiceHasResultError) {
        throw new ConflictException(SCHEDULED_SERVICE_HAS_RESULT_MESSAGE);
      }
      if (error instanceof FixedRouteStopOccupiedError) {
        throw new ConflictException(
          scheduledServiceStopOccupiedMessage(
            formatServiceDay(serviceDate),
            error.serviceNumber,
          ),
        );
      }
      if (error instanceof FixedRouteRescheduleConflictError) {
        throw new ConflictException(
          scheduledServiceRouteConflictMessage(formatServiceDay(serviceDate)),
        );
      }
      throw error;
    }

    const operationalChange =
      dateChanged || timeChanged || vehicleChanged || driverChanged;
    if (!operationalChange) {
      return { service, notification: emptyNotificationSummary() };
    }

    await this.syncChange(service);
    const notification = await this.notifyModification(
      existing,
      service,
      vehicle,
      previousVehicle,
      driver,
      vehicleChanged || driverChanged,
    );
    return { service, notification };
  }

  private buildFixedRouteReschedule(
    existing: ScheduledService,
    serviceDate: Date,
    dateChanged: boolean,
  ): FixedRouteReschedule {
    if (!dateChanged) {
      throw new BadRequestException(
        SCHEDULED_SERVICE_RESCHEDULE_SAME_DATE_MESSAGE,
      );
    }
    if (serviceDate.getTime() < bogotaTodayDate().getTime()) {
      throw new BadRequestException(
        SCHEDULED_SERVICE_RESCHEDULE_PAST_DATE_MESSAGE,
      );
    }
    if (!existing.fixedRouteStopId) {
      throw new BadRequestException(
        SCHEDULED_SERVICE_RESCHEDULE_NO_STOP_MESSAGE,
      );
    }
    return {
      organizationId: existing.organizationId,
      fixedRouteStopId: existing.fixedRouteStopId,
      fromDate: existing.serviceDate,
      toDate: serviceDate,
      reason: scheduledServiceRescheduleReason(formatServiceDay(serviceDate)),
    };
  }

  findClientWasteTypes(
    organizationId: string,
    clientId: string,
    serviceDate: string,
  ) {
    return this.clientWasteTypesPort.findAllowedWasteTypes(
      organizationId,
      clientId,
      serviceDate,
    );
  }

  private async validateWasteTypes(
    organizationId: string,
    clientId: string | null,
    serviceDate: string,
    wasteTypeIds: string[],
  ): Promise<void> {
    if (!clientId) {
      throw new BadRequestException(
        SCHEDULED_SERVICE_CLIENT_REQUIRED_FOR_WASTE_TYPES_MESSAGE,
      );
    }
    if (wasteTypeIds.length === 0) {
      throw new BadRequestException(
        SCHEDULED_SERVICE_WASTE_TYPES_REQUIRED_MESSAGE,
      );
    }
    if (new Set(wasteTypeIds).size !== wasteTypeIds.length) {
      throw new BadRequestException(
        SCHEDULED_SERVICE_WASTE_TYPES_DUPLICATED_MESSAGE,
      );
    }
    const eligibilityError = await findWasteEligibilityError(
      this.clientWasteTypesPort,
      organizationId,
      clientId,
      serviceDate,
      wasteTypeIds,
    );
    if (eligibilityError) throw new BadRequestException(eligibilityError);
  }

  private async storedWasteTypesAreAllowed(
    organizationId: string,
    clientId: string | null,
    serviceDate: string,
    wasteTypeIds: string[],
  ): Promise<boolean> {
    if (!clientId) return false;
    const allowed = new Set(
      (
        await this.clientWasteTypesPort.findAllowedWasteTypes(
          organizationId,
          clientId,
          serviceDate,
        )
      ).map((wasteType) => wasteType.id),
    );
    return wasteTypeIds.every((id) => allowed.has(id));
  }

  private async syncChange(service: ScheduledService): Promise<void> {
    if (!this.changePort) return;
    try {
      await this.changePort.onServiceUpdated({
        serviceId: service.id,
        organizationId: service.organizationId,
        vehicleId: service.vehicleId,
        driverName: service.driverName,
        serviceDate: service.serviceDate,
        pickupTime: service.pickupTime,
      });
    } catch (error) {
      this.logger.error(
        `Failed to sync scheduled service ${service.id} change`,
        error instanceof Error ? error.stack : undefined,
      );
    }
  }

  private async notifyModification(
    previous: ScheduledService,
    service: ScheduledService,
    vehicle: Vehicle,
    previousVehicle: Vehicle | null,
    explicitDriver: Driver | null,
    resourcesChanged: boolean,
  ): Promise<AssignmentNotificationSummary> {
    const currentDrivers = explicitDriver
      ? [explicitDriver]
      : await this.findAssignedDrivers(
          service.organizationId,
          service.vehicleId,
        );
    const clientName = service.clientId
      ? await this.clientDirectoryPort.findClientName(service.clientId)
      : null;
    const { recipients: crewRecips, skipped } = crewRecipients(service.crew);
    const currentRecipients = [
      ...currentDrivers.flatMap(driverRecipient),
      ...crewRecips,
    ];

    const summaries: AssignmentNotificationSummary[] = [
      await this.assignmentNotifications.notify(currentRecipients, skipped, {
        kind: 'SERVICIO',
        change: 'MODIFICACION',
        wasteTypeNames: service.wasteTypes.map((t) => t.name),
        reference: service.serviceNumber,
        vehiclePlate: vehicle.plate,
        previousVehiclePlate: previousVehicle?.plate ?? null,
        driverName: currentDrivers[0]?.name ?? service.driverName ?? null,
        serviceDate: service.serviceDate,
        pickupTime: service.pickupTime,
        clientName,
        weekdays: null,
        crew: service.crew.map((c) => ({ name: c.name, role: c.role })),
        reason: null,
      }),
    ];

    if (resourcesChanged) {
      const previousDrivers = previous.driverId
        ? await this.driversService
            .findOne(previous.driverId, previous.organizationId)
            .then((driver) => [driver])
            .catch(() => [] as Driver[])
        : await this.findAssignedDrivers(
            previous.organizationId,
            previous.vehicleId,
          );
      const currentEmails = new Set(
        currentRecipients.map((recipient) => recipient.email),
      );
      const released: AssignmentRecipient[] = [
        ...previousDrivers.flatMap(driverRecipient),
        ...crewRecipients(previous.crew).recipients,
      ].filter((recipient) => !currentEmails.has(recipient.email));
      if (released.length > 0) {
        summaries.push(
          await this.assignmentNotifications.notify(released, [], {
            kind: 'SERVICIO',
            change: 'DESASIGNACION',
            reference: previous.serviceNumber,
            vehiclePlate: previousVehicle?.plate ?? vehicle.plate,
            previousVehiclePlate: null,
            driverName: null,
            serviceDate: previous.serviceDate,
            pickupTime: previous.pickupTime,
            clientName,
            weekdays: null,
            crew: [],
            reason: null,
          }),
        );
      }
    }

    return mergeNotificationSummaries(summaries);
  }

  private async findDriverIdByName(
    organizationId: string,
    name: string,
  ): Promise<string | null> {
    const normalized = name.trim().toLowerCase();
    const matches = (
      await this.driversService.findAll(organizationId, 'own')
    ).filter(
      (candidate) =>
        candidate.isActive &&
        !candidate.deletedAt &&
        candidate.name.trim().toLowerCase() === normalized,
    );
    return matches.length === 1 ? matches[0].id : null;
  }

  private async findAssignedDrivers(
    organizationId: string,
    vehicleId: string,
  ): Promise<Driver[]> {
    const assignments =
      await this.vehicleAssignmentsService.findActiveByVehicleId(
        organizationId,
        vehicleId,
      );
    const drivers: Driver[] = [];
    for (const assignment of assignments) {
      try {
        drivers.push(
          await this.driversService.findOne(
            assignment.driverId,
            organizationId,
          ),
        );
      } catch {
        continue;
      }
    }
    return drivers;
  }

  private async notifyAssignment(
    service: ScheduledService,
    vehicle: Vehicle,
    explicitDriver: Driver | null,
  ): Promise<AssignmentNotificationSummary> {
    const drivers = explicitDriver
      ? [explicitDriver]
      : await this.findAssignedDrivers(
          service.organizationId,
          service.vehicleId,
        );

    const clientName = service.clientId
      ? await this.clientDirectoryPort.findClientName(service.clientId)
      : null;

    const { recipients: crewRecips, skipped } = crewRecipients(service.crew);

    return this.assignmentNotifications.notify(
      [...drivers.flatMap(driverRecipient), ...crewRecips],
      skipped,
      {
        kind: 'SERVICIO',
        change: 'ASIGNACION',
        wasteTypeNames: service.wasteTypes.map((t) => t.name),
        reference: service.serviceNumber,
        vehiclePlate: vehicle.plate,
        previousVehiclePlate: null,
        driverName: drivers[0]?.name ?? service.driverName ?? null,
        serviceDate: service.serviceDate,
        pickupTime: service.pickupTime,
        clientName,
        weekdays: null,
        crew: service.crew.map((c) => ({ name: c.name, role: c.role })),
        reason: null,
      },
    );
  }

  private async notifyCrew(service: ScheduledService): Promise<void> {
    if (!this.notificationPort) return;

    try {
      const assignments =
        await this.vehicleAssignmentsService.findActiveByVehicleId(
          service.organizationId,
          service.vehicleId,
        );
      if (assignments.length === 0) return;

      const clientName = service.clientId
        ? await this.clientDirectoryPort.findClientName(service.clientId)
        : null;

      await Promise.allSettled(
        assignments.map(async (assignment) => {
          const driver = await this.driversService.findOne(
            assignment.driverId,
            service.organizationId,
          );
          if (!driver.email) return;
          await this.notificationPort!.notifyUrgentServiceToCrew(driver.email, {
            serviceNumber: service.serviceNumber,
            serviceDate: service.serviceDate,
            pickupTime: service.pickupTime,
            label: service.label,
            clientName,
            priority: service.priority as 'ALTA' | 'URGENTE',
          });
        }),
      );
    } catch (error) {
      this.logger.error(
        `Failed to notify crew for scheduled service ${service.id}`,
        error instanceof Error ? error.stack : undefined,
      );
    }
  }

  async cancelAdHoc(id: string, organizationId: string): Promise<void> {
    const service = await this.scheduledServiceRepository.findById(id);
    if (!service || service.organizationId !== organizationId) {
      throw new NotFoundException('Servicio no encontrado.');
    }
    if (service.sourceType !== 'AD_HOC') {
      throw new BadRequestException(
        'Solo se pueden cancelar servicios puntuales (AD_HOC).',
      );
    }
    if (isScheduledServiceCompleted(service.status)) {
      throw new ConflictException(
        'No se puede cancelar un servicio que ya tiene la recolección registrada.',
      );
    }
    if (isRequestLinkedService(service)) {
      await this.cancelRequestService(
        id,
        organizationId,
        service.externalRequestId,
      );
      return;
    }
    await this.scheduledServiceRepository.deleteById(id);
  }

  findAllByExternalRequestId(
    externalRequestId: string,
  ): Promise<ScheduledService[]> {
    return this.scheduledServiceRepository.findAllByExternalRequestId(
      externalRequestId,
    );
  }

  async cancelRequestService(
    id: string,
    organizationId: string,
    externalRequestId: string,
  ): Promise<ScheduledService> {
    const service = await this.scheduledServiceRepository.findById(id);
    if (
      !service ||
      service.organizationId !== organizationId ||
      service.externalRequestId !== externalRequestId
    ) {
      throw new NotFoundException('Servicio no encontrado.');
    }
    if (service.status === 'CANCELADO') {
      throw new ConflictException('Este vehículo ya está cancelado.');
    }
    let cancelled: ScheduledService;
    try {
      cancelled =
        await this.scheduledServiceRepository.cancelRequestService(id);
    } catch (error) {
      if (error instanceof ScheduledServiceLockedError) {
        throw new ConflictException(
          'Este vehículo ya fue ejecutado o ingresó a báscula; no se puede cancelar.',
        );
      }
      throw error;
    }
    await this.syncCancellation(cancelled, externalRequestId);
    return cancelled;
  }

  private async syncCancellation(
    service: ScheduledService,
    externalRequestId: string,
  ): Promise<void> {
    if (!this.changePort) return;
    try {
      await this.changePort.onServiceCancelled({
        serviceId: service.id,
        organizationId: service.organizationId,
        externalRequestId,
      });
    } catch (error) {
      this.logger.error(
        `Failed to sync scheduled service ${service.id} cancellation`,
        error instanceof Error ? error.stack : undefined,
      );
    }
  }

  async updateStatus(
    id: string,
    organizationId: string,
    status: ScheduledServiceStatus,
  ): Promise<ScheduledService> {
    const service = await this.scheduledServiceRepository.findById(id);
    if (!service || service.organizationId !== organizationId) {
      throw new NotFoundException('Servicio no encontrado.');
    }
    if (status === 'PENDIENTE_INGRESO') {
      throw new BadRequestException(
        'El estado "Pendiente de ingreso" solo se asigna al registrar la recolección.',
      );
    }
    const weighing = await isModuleEnabled(
      this.prisma,
      organizationId,
      'WEIGHING',
    );
    if (!weighing) {
      return this.updateStatusWithoutScale(service, status);
    }
    if (service.status === 'PENDIENTE_INGRESO') {
      throw new ConflictException(
        'El servicio está pendiente de ingreso a báscula; su estado cambia al registrar el pesaje.',
      );
    }
    if (await this.scheduledServiceRepository.hasDisposalTripEntry(id)) {
      throw new ConflictException(
        'El servicio ya ingresó a báscula; su estado no se puede modificar.',
      );
    }
    if (
      status === 'EJECUTADO' &&
      DRIVER_OPERATED_STATUSES.includes(service.status)
    ) {
      throw new ConflictException(
        'El servicio se completa cuando el vehículo ingresa a báscula.',
      );
    }
    if (status === 'CANCELADO' && isRequestLinkedService(service)) {
      return this.cancelRequestService(
        id,
        organizationId,
        service.externalRequestId,
      );
    }
    const completedAt =
      status === 'EJECUTADO' ? (service.completedAt ?? new Date()) : null;
    const updated = await this.scheduledServiceRepository.updateStatus(
      id,
      status,
      completedAt,
    );
    if (service.status === 'CANCELADO' && isRequestLinkedService(updated)) {
      await this.syncChange(updated);
    }
    return updated;
  }

  private async updateStatusWithoutScale(
    service: ScheduledService,
    status: ScheduledServiceStatus,
  ): Promise<ScheduledService> {
    if (status === 'CANCELADO' && isRequestLinkedService(service)) {
      return this.cancelRequestService(
        service.id,
        service.organizationId,
        service.externalRequestId,
      );
    }
    const completedAt =
      status === 'EJECUTADO' ? (service.completedAt ?? new Date()) : null;
    const updated = await this.scheduledServiceRepository.updateStatus(
      service.id,
      status,
      completedAt,
    );
    if (service.status === 'CANCELADO' && isRequestLinkedService(updated)) {
      await this.syncChange(updated);
    }
    if (
      (status === 'EJECUTADO') !== (service.status === 'EJECUTADO') &&
      isRequestLinkedService(updated)
    ) {
      await this.notifyServiceCompleted(updated);
    }
    return updated;
  }

  private async notifyServiceCompleted(
    service: ScheduledService,
  ): Promise<void> {
    if (!this.serviceCompletion) return;
    try {
      await this.serviceCompletion.onServicesCompleted({
        organizationId: service.organizationId,
        serviceIds: [service.id],
        tripId: null,
        ticketNumber: null,
        reason: 'CIERRE_MANUAL',
      });
    } catch (error) {
      this.logger.error(
        `No se pudo notificar la finalización del servicio ${service.id}`,
        error instanceof Error ? error.stack : undefined,
      );
    }
  }

  async recordResult(
    id: string,
    organizationId: string,
    actorUserId: string | null,
    input: {
      executionResult: ScheduledServiceExecutionResult;
      servicesAttendedCount: number;
      discharges: {
        wasteTypeId: string;
        quantity: number;
        measurementUnitId?: string;
      }[];
    },
  ): Promise<ScheduledServiceResult> {
    const service = await this.scheduledServiceRepository.findById(id);
    if (!service || service.organizationId !== organizationId) {
      throw new NotFoundException('Servicio no encontrado.');
    }
    if (service.clientId) {
      const eligibilityError = await findWasteEligibilityError(
        this.clientWasteTypesPort,
        organizationId,
        service.clientId,
        service.serviceDate.toISOString().slice(0, 10),
        input.discharges.map((discharge) => discharge.wasteTypeId),
        plannedWasteTypeIdsOf(service),
      );
      if (eligibilityError) throw new BadRequestException(eligibilityError);
    }
    const result = await this.scheduledServiceResultRepository.upsert({
      organizationId,
      scheduledServiceId: id,
      executionResult: input.executionResult,
      servicesAttendedCount: input.servicesAttendedCount,
      discharges: input.discharges,
      recordedByUserId: actorUserId,
    });
    if (
      service.status === 'EJECUTADO' &&
      isRequestLinkedService(service) &&
      !(await isModuleEnabled(this.prisma, organizationId, 'WEIGHING'))
    ) {
      await this.notifyServiceCompleted(service);
    }
    return result;
  }

  async updatePriority(
    id: string,
    organizationId: string,
    priority: ScheduledServicePriority,
  ): Promise<ScheduledService> {
    const existing = await this.scheduledServiceRepository.findById(id);
    if (!existing || existing.organizationId !== organizationId) {
      throw new NotFoundException('Servicio no encontrado.');
    }
    const service = await this.scheduledServiceRepository.updatePriority(
      id,
      priority,
    );

    if (CREW_NOTIFIED_PRIORITIES.includes(priority)) {
      await this.notifyCrew(service);
    }

    return service;
  }
}
