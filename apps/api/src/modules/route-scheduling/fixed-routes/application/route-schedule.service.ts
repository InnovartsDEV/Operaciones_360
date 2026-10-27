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
import { VEHICLE_CLIENT_FLEET_ONLY_MESSAGE } from '../../domain/fleet-owner';
import { weekdayCodeFor } from '../domain/weekday-code';
import {
  CLIENT_DIRECTORY_PORT,
  type ClientDirectoryPort,
} from '../../domain/ports/client-directory.port';
import { VehiclesService } from '../../vehicles/application/vehicles.service';
import { AuditLogService } from '../../../audit/application/audit-log.service';
import { VehicleAssignmentsService } from '../../fleets/vehicle-assignments/application/vehicle-assignments.service';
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
    private readonly vehicleAssignmentsService: VehicleAssignmentsService,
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
    const biogerClientIds = routes
      .filter((route) => !route.clientId)
      .flatMap((route) => route.stops.map((stop) => stop.clientId));
    const windows =
      this.contractCoverage && biogerClientIds.length > 0
        ? await this.contractCoverage.findContractWindows(
            organizationId,
            biogerClientIds,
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
    services: ScheduledService[];
    notification: AssignmentNotificationSummary;
  }> {
    if (dto.fromVehicleId === dto.toVehicleId) {
      throw new BadRequestException(
        'El vehículo alterno debe ser distinto al vehículo con novedad.',
      );
    }

    const fromVehicle = await this.vehiclesService.findOne(
      dto.fromVehicleId,
      organizationId,
    );
    const toVehicle = await this.vehiclesService.findOne(
      dto.toVehicleId,
      organizationId,
    );

    if (toVehicle.clientId && fromVehicle.clientId !== toVehicle.clientId) {
      throw new BadRequestException(VEHICLE_CLIENT_FLEET_ONLY_MESSAGE);
    }

    const date = parseServiceDate(dto.date);
    const services = await this.scheduledServiceRepository.reassignVehicle(
      organizationId,
      dto.fromVehicleId,
      dto.toVehicleId,
      date,
    );
    if (services.length === 0) {
      throw new BadRequestException(
        'No hay servicios programados para ese vehículo en esa fecha.',
      );
    }

    await this.auditLogService.record({
      action: 'scheduledService.vehicleReassigned',
      entityType: 'ScheduledService',
      entityId: null,
      organizationId,
      actorUserId,
      requestId: null,
      ipAddress: null,
      userAgent: null,
      metadata: {
        body: {
          fromVehicleId: dto.fromVehicleId,
          toVehicleId: dto.toVehicleId,
          reason: dto.reason,
          date: dto.date,
          serviceIds: services.map((s) => s.id),
        },
      },
    });

    const notification = await this.notifyReassignment(
      organizationId,
      dto,
      date,
      fromVehicle.plate,
      toVehicle.plate,
      services,
    );

    return { services, notification };
  }

  private async notifyReassignment(
    organizationId: string,
    dto: ReassignVehicle,
    date: Date,
    fromVehiclePlate: string,
    toVehiclePlate: string,
    services: ScheduledService[],
  ): Promise<AssignmentNotificationSummary> {
    const [fromAssignments, toAssignments] = await Promise.all([
      this.vehicleAssignmentsService.findActiveByVehicleId(
        organizationId,
        dto.fromVehicleId,
      ),
      this.vehicleAssignmentsService.findActiveByVehicleId(
        organizationId,
        dto.toVehicleId,
      ),
    ]);

    const resolveDrivers = async (
      assignments: { driverId: string }[],
    ): Promise<Driver[]> => {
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
          // conductor eliminado desde la asignación; se omite del envío
        }
      }
      return drivers;
    };

    const [fromDrivers, toDrivers] = await Promise.all([
      resolveDrivers(fromAssignments),
      resolveDrivers(toAssignments),
    ]);

    const reference =
      services.length === 1
        ? (services[0].serviceNumber ?? services[0].label)
        : `${services.length} servicios`;
    const crew = crewRecipients(services.flatMap((s) => s.crew));

    const summaries: AssignmentNotificationSummary[] = [];

    const toRecipients = toDrivers.flatMap(driverRecipient);
    if (toRecipients.length > 0 || crew.recipients.length > 0) {
      summaries.push(
        await this.assignmentNotifications.notify(
          [...toRecipients, ...crew.recipients],
          crew.skipped,
          {
            kind: 'VEHICULO',
            change: 'REASIGNACION',
            reference,
            vehiclePlate: toVehiclePlate,
            previousVehiclePlate: fromVehiclePlate,
            driverName: toDrivers[0]?.name ?? null,
            serviceDate: date,
            pickupTime: null,
            clientName: null,
            weekdays: null,
            crew: services
              .flatMap((s) => s.crew)
              .map((c) => ({ name: c.name, role: c.role })),
            reason: dto.reason,
          },
        ),
      );
    }

    const fromRecipients = fromDrivers.flatMap(driverRecipient);
    if (fromRecipients.length > 0) {
      summaries.push(
        await this.assignmentNotifications.notify(fromRecipients, [], {
          kind: 'VEHICULO',
          change: 'DESASIGNACION',
          reference,
          vehiclePlate: fromVehiclePlate,
          previousVehiclePlate: null,
          driverName: null,
          serviceDate: date,
          pickupTime: null,
          clientName: null,
          weekdays: null,
          crew: [],
          reason: dto.reason,
        }),
      );
    }

    return mergeNotificationSummaries(summaries);
  }
}
