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
  type AssignmentNotificationSummary,
  type ScheduledServiceStatus,
} from '@repo/shared';
import { VehiclesService } from '../../vehicles/application/vehicles.service';
import type { Vehicle } from '../../vehicles/domain/entities/vehicle.entity';
import { VehicleAvailabilityService } from '../../availability/application/vehicle-availability.service';
import { VehicleAssignmentsService } from '../../fleets/vehicle-assignments/application/vehicle-assignments.service';
import { DriversService } from '../../fleets/drivers/application/drivers.service';
import type { Driver } from '../../fleets/drivers/domain/entities/driver.entity';
import { addMinutesToTime } from '../../domain/time-window';
import { parseServiceDate } from '../../fixed-routes/domain/parse-service-date';
import { AssignmentNotificationsService } from '../../notifications/application/assignment-notifications.service';
import {
  crewRecipients,
  driverRecipient,
} from '../../notifications/domain/recipients';
import {
  SCHEDULED_SERVICE_REPOSITORY,
  ScheduledServiceLockedError,
  type ScheduledServiceRepositoryPort,
} from '../../fixed-routes/domain/ports/scheduled-service.repository.port';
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
  SCHEDULING_NOTIFICATION_PORT,
  type SchedulingNotificationPort,
} from '../../domain/ports/scheduling-notification.port';

const CREW_NOTIFIED_PRIORITIES: ScheduledServicePriority[] = [
  'ALTA',
  'URGENTE',
];

const DRIVER_OPERATED_STATUSES: ScheduledServiceStatus[] = [
  'EN_RUTA',
  'RECOLECTANDO',
];

export type ScheduleAdHocInput = {
  organizationId: string;
  externalRequestId: string;
  vehicleId: string;
  clientId: string | null;
  serviceDate: string;
  pickupTime: string;
  durationMinutes: number;
  driverId?: string | null;
  driverName: string | null;
  label: string | null;
  estimatedLoad: number;
  notificationEmail?: string | null;
  priority: ScheduledServicePriority;
  crew?: CrewMemberInput[];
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
    private readonly assignmentNotifications: AssignmentNotificationsService,
    @Optional()
    @Inject(SCHEDULING_NOTIFICATION_PORT)
    private readonly notificationPort?: SchedulingNotificationPort,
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
      throw new BadRequestException(
        'Vehículo no válido para esta organización.',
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
        throw new BadRequestException(
          'Conductor no válido para esta organización.',
        );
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
      input.durationMinutes,
      input.externalRequestId,
    );
    if (conflict) {
      throw new ConflictException(
        `El vehículo ya tiene la recolección ${conflict.label} programada de ${conflict.pickupTime} a ${addMinutesToTime(conflict.pickupTime, conflict.durationMinutes)}. Elige otra hora o vehículo.`,
      );
    }

    let service: ScheduledService;
    try {
      service = await this.scheduledServiceRepository.upsertAdHoc({
        organizationId: input.organizationId,
        vehicleId: input.vehicleId,
        clientId: input.clientId,
        serviceDate: parseServiceDate(input.serviceDate),
        pickupTime: input.pickupTime,
        durationMinutes: input.durationMinutes,
        driverId: input.driverId ?? assignedDriver?.id ?? namedDriverId,
        driverName: input.driverName ?? assignedDriver?.name ?? null,
        label: input.label,
        estimatedLoad: input.estimatedLoad,
        notificationEmail: input.notificationEmail ?? null,
        externalRequestId: input.externalRequestId,
        priority: input.priority,
        crew: input.crew ?? [],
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

  private async findDriverIdByName(
    organizationId: string,
    name: string,
  ): Promise<string | null> {
    const normalized = name.trim().toLowerCase();
    const matches = (await this.driversService.findAll(organizationId)).filter(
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
      [...drivers.map(driverRecipient), ...crewRecips],
      skipped,
      {
        kind: 'SERVICIO',
        change: 'ASIGNACION',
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
    await this.scheduledServiceRepository.deleteById(id);
  }

  findByExternalRequestId(
    externalRequestId: string,
  ): Promise<ScheduledService | null> {
    return this.scheduledServiceRepository.findByExternalRequestId(
      externalRequestId,
    );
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
      const vehicle = await this.vehiclesService.findOne(
        service.vehicleId,
        organizationId,
      );
      if (vehicle.requiresWeighing) {
        throw new ConflictException(
          'Este vehículo debe pasar por báscula; el servicio se completa cuando el conductor registra la recolección y el vehículo ingresa a báscula.',
        );
      }
    }
    const completedAt =
      status === 'EJECUTADO' ? (service.completedAt ?? new Date()) : null;
    return this.scheduledServiceRepository.updateStatus(
      id,
      status,
      completedAt,
    );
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
    return this.scheduledServiceResultRepository.upsert({
      organizationId,
      scheduledServiceId: id,
      executionResult: input.executionResult,
      servicesAttendedCount: input.servicesAttendedCount,
      discharges: input.discharges,
      recordedByUserId: actorUserId,
    });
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
