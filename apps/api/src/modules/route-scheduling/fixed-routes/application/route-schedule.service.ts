import { vehicleLabel } from '@repo/shared';
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import type {
  AssignmentNotificationSummary,
  ExcludeService,
  ReassignVehicle,
  ScheduleOutOfContractStop,
} from '@repo/shared';
import {
  CLIENT_CONTRACT_COVERAGE_PORT,
  type ClientContractCoveragePort,
  type ContractWindow,
} from '../../domain/ports/client-contract-coverage.port';
import { isDateCovered } from '../../domain/contract-coverage';
import type { ScheduledService } from '../domain/entities/scheduled-service.entity';
import {
  FIXED_ROUTE_REPOSITORY,
  type FixedRouteRepositoryPort,
} from '../domain/ports/fixed-route.repository.port';
import {
  RouteStopAlreadyExcludedError,
  SCHEDULED_SERVICE_REPOSITORY,
  ScheduledServiceHasCollectionError,
  type ScheduledServiceRepositoryPort,
} from '../domain/ports/scheduled-service.repository.port';
import {
  ROUTE_EXCLUSION_REPOSITORY,
  type RouteExclusionRepositoryPort,
} from '../domain/ports/route-exclusion.repository.port';
import { parseServiceDate } from '../domain/parse-service-date';
import {
  assertDriverFleetAllowed,
  assertVehicleFleetAllowed,
} from '../../domain/fleet-owner';
import { weekdayCodeFor } from '../domain/weekday-code';
import {
  CLIENT_DIRECTORY_PORT,
  type ClientDirectoryPort,
} from '../../domain/ports/client-directory.port';
import { VehiclesService } from '../../vehicles/application/vehicles.service';
import { AuditLogService } from '../../../core/audit/application/audit-log.service';
import { DriversService } from '../../fleets/drivers/application/drivers.service';
import type { Driver } from '../../fleets/drivers/domain/entities/driver.entity';
import { AssignmentNotificationsService } from '../../notifications/application/assignment-notifications.service';
import {
  crewRecipients,
  driverRecipient,
  mergeNotificationSummaries,
} from '../../notifications/domain/recipients';

export type DaySchedule = {
  date: string;
  services: ScheduledService[];
  outOfContract: ScheduleOutOfContractStop[];
};

@Injectable()
export class RouteScheduleService {
  private readonly logger = new Logger('App - RouteSchedule');
  private readonly reportedOutOfContract = new Set<string>();

  constructor(
    @Inject(FIXED_ROUTE_REPOSITORY)
    private readonly fixedRouteRepository: FixedRouteRepositoryPort,
    @Inject(SCHEDULED_SERVICE_REPOSITORY)
    private readonly scheduledServiceRepository: ScheduledServiceRepositoryPort,
    @Inject(ROUTE_EXCLUSION_REPOSITORY)
    private readonly routeExclusionRepository: RouteExclusionRepositoryPort,
    private readonly vehiclesService: VehiclesService,
    private readonly auditLogService: AuditLogService,
    private readonly driversService: DriversService,
    private readonly assignmentNotifications: AssignmentNotificationsService,
    @Inject(CLIENT_DIRECTORY_PORT)
    private readonly clientDirectory: ClientDirectoryPort,
    @Optional()
    @Inject(CLIENT_CONTRACT_COVERAGE_PORT)
    private readonly contractCoverage?: ClientContractCoveragePort,
  ) {}

  async getSchedule(
    organizationId: string,
    dateParam: string,
  ): Promise<DaySchedule> {
    const date = parseServiceDate(dateParam);
    const outOfContract = await this.materializeForDate(organizationId, date);
    const services = await this.scheduledServiceRepository.findByDate(
      organizationId,
      date,
    );
    const day = {
      date: date.toISOString().slice(0, 10),
      services,
      outOfContract,
    };
    await Promise.all([
      this.attachClientNames([day]),
      this.attachRescheduledOrigins([day]),
    ]);
    return day;
  }

  async getWeek(
    organizationId: string,
    weekStartParam: string,
  ): Promise<DaySchedule[]> {
    const start = parseServiceDate(weekStartParam);
    const dates = Array.from({ length: 7 }, (_, i) => {
      const date = new Date(start);
      date.setUTCDate(date.getUTCDate() + i);
      return date;
    });

    const days: DaySchedule[] = await Promise.all(
      dates.map(async (date) => {
        const outOfContract = await this.materializeForDate(
          organizationId,
          date,
        );
        const services = await this.scheduledServiceRepository.findByDate(
          organizationId,
          date,
        );
        return {
          date: date.toISOString().slice(0, 10),
          services,
          outOfContract,
        };
      }),
    );

    await Promise.all([
      this.attachClientNames(days),
      this.attachRescheduledOrigins(days),
    ]);
    return days;
  }

  private async attachRescheduledOrigins(days: DaySchedule[]) {
    const services = days.flatMap((day) => day.services);
    const origins = await this.routeExclusionRepository.findRescheduledOrigins(
      services
        .filter((service) => service.sourceType === 'FIXED_ROUTE')
        .map((service) => service.id),
    );
    for (const service of services) {
      const origin = origins.get(service.id);
      service.rescheduledFrom = origin
        ? origin.toISOString().slice(0, 10)
        : null;
    }
  }

  private async attachClientNames(days: DaySchedule[]) {
    const clientIds = [
      ...new Set(
        [
          ...days.flatMap((day) => day.services).map((s) => s.clientId),
          ...days.flatMap((day) => day.outOfContract).map((s) => s.clientId),
        ].filter((id): id is string => !!id),
      ),
    ];
    if (clientIds.length === 0) return;
    const names = await this.clientDirectory.findClientNames(clientIds);
    for (const day of days) {
      for (const service of day.services) {
        const name = service.clientId ? names[service.clientId] : undefined;
        if (name) service.clientName = name;
      }
      for (const stop of day.outOfContract) {
        stop.clientName = names[stop.clientId] ?? null;
      }
    }
  }

  async materializeForDate(
    organizationId: string,
    date: Date,
  ): Promise<ScheduleOutOfContractStop[]> {
    const weekday = weekdayCodeFor(date);
    const routes = await this.fixedRouteRepository.findActiveByWeekday(
      organizationId,
      weekday,
      date,
    );

    if (routes.length === 0) return [];

    const excludedStopIds = new Set(
      await this.routeExclusionRepository.findExcludedStopIds(date),
    );
    const isoDate = date.toISOString().slice(0, 10);
    const contractClientIds = routes
      .filter((route) => !route.clientId)
      .flatMap((route) => route.stops.map((stop) => stop.clientId));
    const windows =
      this.contractCoverage && contractClientIds.length > 0
        ? await this.contractCoverage.findContractWindows(
            organizationId,
            contractClientIds,
          )
        : new Map<string, ContractWindow[]>();
    const outOfContract: ScheduleOutOfContractStop[] = [];

    for (const route of routes) {
      for (const stop of route.stops) {
        if (excludedStopIds.has(stop.id)) continue;
        if (
          !route.clientId &&
          !isDateCovered(windows.get(stop.clientId), isoDate)
        ) {
          outOfContract.push({
            fixedRouteId: route.id,
            fixedRouteName: route.name ?? null,
            fixedRouteStopId: stop.id,
            clientId: stop.clientId,
            clientName: null,
          });
          this.reportOutOfContract(
            organizationId,
            isoDate,
            route.id,
            stop.clientId,
          );
          continue;
        }

        await this.scheduledServiceRepository.upsert({
          organizationId,
          fixedRouteId: route.id,
          fixedRouteStopId: stop.id,
          vehicleId: route.vehicleId,
          clientId: stop.clientId,
          driverId: route.driverId,
          serviceDate: date,
          wasteTypeIds: stop.wasteTypes.map((wasteType) => wasteType.id),
          ...(route.clientId
            ? {
                clientDelivery: {
                  pickupTime: route.pickupTime ?? null,
                  referenceWasteRequestId:
                    route.referenceWasteRequestId ?? null,
                  wastes: stop.wasteTypes.map((wasteType) => ({
                    wasteTypeId: wasteType.id,
                    declaredQuantity: wasteType.declaredQuantity ?? null,
                    measurementUnitId: wasteType.measurementUnitId ?? null,
                  })),
                },
              }
            : {}),
        });
      }
    }
    return outOfContract;
  }

  private reportOutOfContract(
    organizationId: string,
    isoDate: string,
    fixedRouteId: string,
    clientId: string,
  ): void {
    const key = `${organizationId}:${isoDate}:${fixedRouteId}:${clientId}`;
    if (this.reportedOutOfContract.has(key)) return;
    this.reportedOutOfContract.add(key);
    this.logger.warn(
      `Ruta fija ${fixedRouteId}: no se generó el servicio del cliente ${clientId} el ${isoDate} porque está fuera de la vigencia de su contrato.`,
    );
  }

  async excludeService(organizationId: string, dto: ExcludeService) {
    const stop = await this.fixedRouteRepository.findStopById(
      dto.fixedRouteStopId,
    );
    if (!stop) {
      throw new NotFoundException('Route stop not found');
    }

    const route = await this.fixedRouteRepository.findById(stop.fixedRouteId);
    if (!route || route.organizationId !== organizationId) {
      throw new NotFoundException('Route stop not found');
    }

    const date = parseServiceDate(dto.date);
    try {
      return await this.scheduledServiceRepository.excludeStopOnDate({
        organizationId,
        fixedRouteStopId: dto.fixedRouteStopId,
        date,
        reason: dto.reason,
      });
    } catch (error) {
      if (
        error instanceof ScheduledServiceHasCollectionError ||
        error instanceof RouteStopAlreadyExcludedError
      ) {
        throw new ConflictException(error.message);
      }
      throw error;
    }
  }

  async reassignVehicle(
    organizationId: string,
    dto: ReassignVehicle,
    actorUserId: string,
  ): Promise<{
    service: ScheduledService;
    notification: AssignmentNotificationSummary;
  }> {
    const current = await this.scheduledServiceRepository.findById(
      dto.serviceId,
    );
    if (!current || current.organizationId !== organizationId) {
      throw new NotFoundException('Servicio programado no encontrado.');
    }
    if (
      current.vehicleId === dto.toVehicleId &&
      current.driverId === dto.driverId
    ) {
      throw new BadRequestException(
        'Selecciona un vehículo o un conductor distinto al actual.',
      );
    }

    const [fromVehicle, toVehicle, driver] = await Promise.all([
      this.vehiclesService.findOne(current.vehicleId, organizationId),
      this.vehiclesService.findOne(dto.toVehicleId, organizationId),
      this.driversService.findOne(dto.driverId, organizationId),
    ]);
    if (!toVehicle.isActive) {
      throw new BadRequestException('El vehículo seleccionado está inactivo.');
    }
    if (!driver.isActive) {
      throw new BadRequestException('El conductor seleccionado está inactivo.');
    }
    assertVehicleFleetAllowed(toVehicle, [current.clientId]);
    assertDriverFleetAllowed(driver, [current.clientId]);

    const service = await this.scheduledServiceRepository.reassignService(
      organizationId,
      current.id,
      { vehicleId: toVehicle.id, driverId: driver.id, driverName: driver.name },
    );
    if (!service) {
      throw new ConflictException(
        'El servicio ya fue ejecutado o cancelado; no se puede cambiar el vehículo.',
      );
    }

    await this.auditLogService.record({
      action: 'scheduledService.vehicleReassigned',
      entityType: 'ScheduledService',
      entityId: service.id,
      organizationId,
      actorUserId,
      requestId: null,
      ipAddress: null,
      userAgent: null,
      metadata: {
        body: {
          serviceId: service.id,
          serviceDate: service.serviceDate.toISOString().slice(0, 10),
          fromVehicleId: current.vehicleId,
          toVehicleId: toVehicle.id,
          fromDriverId: current.driverId,
          toDriverId: driver.id,
          reason: dto.reason,
        },
      },
    });

    const previousDriver =
      current.driverId && current.driverId !== driver.id
        ? await this.driversService
            .findOne(current.driverId, organizationId)
            .catch(() => null)
        : null;

    const notification = await this.notifyReassignment(
      organizationId,
      dto.reason,
      service,
      fromVehicle.id === toVehicle.id ? null : vehicleLabel(fromVehicle),
      vehicleLabel(toVehicle),
      driver,
      previousDriver,
    );

    return { service, notification };
  }

  private async notifyReassignment(
    organizationId: string,
    reason: string,
    service: ScheduledService,
    previousVehiclePlate: string | null,
    vehiclePlate: string,
    driver: Driver,
    previousDriver: Driver | null,
  ): Promise<AssignmentNotificationSummary> {
    const clientName = service.clientId
      ? ((await this.clientDirectory.findClientNames([service.clientId]))[
          service.clientId
        ] ?? null)
      : null;
    const reference = service.serviceNumber ?? service.label;
    const crew = crewRecipients(service.crew);
    const summaries: AssignmentNotificationSummary[] = [];

    const recipients = [...driverRecipient(driver), ...crew.recipients];
    if (recipients.length > 0) {
      summaries.push(
        await this.assignmentNotifications.notify(recipients, crew.skipped, {
          kind: 'VEHICULO',
          change: 'REASIGNACION',
          reference,
          vehiclePlate,
          previousVehiclePlate,
          driverName: driver.name,
          serviceDate: service.serviceDate,
          pickupTime: service.pickupTime,
          clientName,
          weekdays: null,
          crew: service.crew.map((c) => ({ name: c.name, role: c.role })),
          reason,
        }),
      );
    }

    const previousRecipients = previousDriver
      ? driverRecipient(previousDriver)
      : [];
    if (previousRecipients.length > 0) {
      summaries.push(
        await this.assignmentNotifications.notify(previousRecipients, [], {
          kind: 'VEHICULO',
          change: 'DESASIGNACION',
          reference,
          vehiclePlate: previousVehiclePlate ?? vehiclePlate,
          previousVehiclePlate: null,
          driverName: null,
          serviceDate: service.serviceDate,
          pickupTime: service.pickupTime,
          clientName,
          weekdays: null,
          crew: [],
          reason,
        }),
      );
    }

    return mergeNotificationSummaries(summaries);
  }
}
