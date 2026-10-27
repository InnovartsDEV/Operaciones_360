import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import {
  FIXED_ROUTE_WASTE_TYPE_INVALID_MESSAGE,
  fixedRouteStopHasHistoryMessage,
  SCHEDULED_SERVICE_WASTE_TYPES_DUPLICATED_MESSAGE,
  SCHEDULED_SERVICE_WASTE_TYPES_REQUIRED_MESSAGE,
  ordinaryWasteBlockedMessage,
  type AssignmentNotificationSummary,
  type CreateFixedRoute,
  type FixedRouteWasteTypeOptions,
  type UpdateFixedRoute,
} from '@repo/shared';
import {
  CLIENT_WASTE_TYPES_PORT,
  type ClientWasteTypesPort,
} from '../../domain/ports/client-waste-types.port';
import {
  assertDriverFleetAllowed,
  assertVehicleFleetAllowed,
} from '../../domain/fleet-owner';
import { findWasteEligibilityError } from '../../domain/waste-eligibility';
import { bogotaTodayDate } from '../../../../common/date/bogota-date';
import {
  CLIENT_CONTRACT_COVERAGE_PORT,
  type ClientContractCoveragePort,
} from '../../domain/ports/client-contract-coverage.port';
import { rangeHasCoverageGap } from '../../domain/contract-coverage';
import {
  RECURRING_DEMAND_PORT,
  type ClientRecurringReference,
  type RecurringDemandPort,
} from '../../domain/ports/recurring-demand.port';
import {
  CLIENT_FINAL_DESTINATION_PORT,
  type ClientFinalDestinationPort,
} from '../../domain/ports/client-final-destination.port';
import {
  FIXED_ROUTE_REPOSITORY,
  FixedRouteStopHasHistoryError,
  type FixedRouteFilters,
  type FixedRouteRepositoryPort,
} from '../domain/ports/fixed-route.repository.port';
import {
  CLIENT_DIRECTORY_PORT,
  type ClientDirectoryPort,
} from '../../domain/ports/client-directory.port';
import type { FixedRoute } from '../domain/entities/fixed-route.entity';
import {
  VEHICLE_REPOSITORY,
  type VehicleRepositoryPort,
} from '../../vehicles/domain/ports/vehicle.repository.port';
import type { Vehicle } from '../../vehicles/domain/entities/vehicle.entity';
import {
  DISPOSAL_SITE_REPOSITORY,
  type DisposalSiteRepositoryPort,
} from '../../../parameters/disposal-sites/domain/ports/disposal-site.repository.port';
import {
  ZONE_REPOSITORY,
  type ZoneRepositoryPort,
} from '../../../parameters/zones/domain/ports/zone.repository.port';
import {
  DRIVER_REPOSITORY,
  type DriverRepositoryPort,
} from '../../fleets/drivers/domain/ports/driver.repository.port';
import type { Driver } from '../../fleets/drivers/domain/entities/driver.entity';
import { AssignmentNotificationsService } from '../../notifications/application/assignment-notifications.service';
import {
  crewRecipients,
  driverRecipient,
  emptyNotificationSummary,
  mergeNotificationSummaries,
  type AssignmentRecipient,
} from '../../notifications/domain/recipients';

@Injectable()
export class FixedRoutesService {
  constructor(
    @Inject(FIXED_ROUTE_REPOSITORY)
    private readonly fixedRouteRepository: FixedRouteRepositoryPort,
    @Inject(VEHICLE_REPOSITORY)
    private readonly vehicleRepository: VehicleRepositoryPort,
    @Inject(DISPOSAL_SITE_REPOSITORY)
    private readonly disposalSiteRepository: DisposalSiteRepositoryPort,
    @Inject(DRIVER_REPOSITORY)
    private readonly driverRepository: DriverRepositoryPort,
    @Inject(ZONE_REPOSITORY)
    private readonly zoneRepository: ZoneRepositoryPort,
    private readonly assignmentNotifications: AssignmentNotificationsService,
    @Optional()
    @Inject(RECURRING_DEMAND_PORT)
    private readonly recurringDemand?: RecurringDemandPort,
    @Optional()
    @Inject(CLIENT_FINAL_DESTINATION_PORT)
    private readonly clientFinalDestination?: ClientFinalDestinationPort,
    @Optional()
    @Inject(CLIENT_WASTE_TYPES_PORT)
    private readonly clientWasteTypes?: ClientWasteTypesPort,
    @Optional()
    @Inject(CLIENT_DIRECTORY_PORT)
    private readonly clientDirectory?: ClientDirectoryPort,
    @Optional()
    @Inject(CLIENT_CONTRACT_COVERAGE_PORT)
    private readonly contractCoverage?: ClientContractCoveragePort,
  ) {}

  async findClientWasteTypeOptions(
    organizationId: string,
    clientId: string,
    date: string,
  ): Promise<FixedRouteWasteTypeOptions> {
    if (!this.clientWasteTypes) return { source: 'CATALOGO', items: [] };
    const tariff = await this.clientWasteTypes.findAllowedWasteTypes(
      organizationId,
      clientId,
      date,
    );
    if (tariff.length > 0) return { source: 'TARIFA', items: tariff };
    return {
      source: 'CATALOGO',
      items: await this.clientWasteTypes.findCatalogWasteTypes(
        organizationId,
        clientId,
      ),
    };
  }

  async findTariffWasteTypeIds(
    organizationId: string,
    clientId: string,
  ): Promise<string[]> {
    if (!this.clientWasteTypes) return [];
    const wasteTypes = await this.clientWasteTypes.findAllowedWasteTypes(
      organizationId,
      clientId,
      bogotaTodayDate().toISOString().slice(0, 10),
    );
    return wasteTypes.map((wasteType) => wasteType.id);
  }

  private async assertStopWasteTypes(
    organizationId: string,
    startDate: string | null | undefined,
    stops: { clientId: string; wasteTypeIds: string[] }[],
  ): Promise<void> {
    for (const stop of stops) {
      if (stop.wasteTypeIds.length === 0) {
        throw new BadRequestException(
          SCHEDULED_SERVICE_WASTE_TYPES_REQUIRED_MESSAGE,
        );
      }
      if (new Set(stop.wasteTypeIds).size !== stop.wasteTypeIds.length) {
        throw new BadRequestException(
          SCHEDULED_SERVICE_WASTE_TYPES_DUPLICATED_MESSAGE,
        );
      }
    }
    const port = this.clientWasteTypes;
    if (!port) return;
    const today = bogotaTodayDate().toISOString().slice(0, 10);
    const date = startDate && startDate > today ? startDate : today;
    for (const stop of stops) {
      const tariff = await port.findAllowedWasteTypes(
        organizationId,
        stop.clientId,
        date,
      );
      if (tariff.length > 0) {
        const error = await findWasteEligibilityError(
          port,
          organizationId,
          stop.clientId,
          date,
          stop.wasteTypeIds,
        );
        if (error) throw new BadRequestException(error);
        continue;
      }
      const catalog = new Set(
        (await port.findCatalogWasteTypes(organizationId, stop.clientId)).map(
          (wasteType) => wasteType.id,
        ),
      );
      const rejected = stop.wasteTypeIds.find((id) => !catalog.has(id));
      if (!rejected) continue;
      const rejection = await port.describeRejection(
        organizationId,
        stop.clientId,
        rejected,
      );
      throw new BadRequestException(
        rejection.blockedAsOrdinary
          ? ordinaryWasteBlockedMessage(
              rejection.clientName,
              rejection.wasteTypeName,
            )
          : FIXED_ROUTE_WASTE_TYPE_INVALID_MESSAGE,
      );
    }
  }

  findClientReference(
    organizationId: string,
    clientId: string,
  ): Promise<ClientRecurringReference | null> {
    if (!this.recurringDemand) return Promise.resolve(null);
    return this.recurringDemand.findClientRecurringReference(
      organizationId,
      clientId,
    );
  }

  findClientFinalDestinations(
    organizationId: string,
    clientIds: string[],
  ): Promise<Record<string, string[]>> {
    if (!this.clientFinalDestination) return Promise.resolve({});
    return this.clientFinalDestination.findClientFinalDestinationSiteIds(
      organizationId,
      clientIds,
    );
  }

  async create(
    organizationId: string,
    dto: CreateFixedRoute,
  ): Promise<{
    fixedRoute: FixedRoute;
    notification: AssignmentNotificationSummary;
    contractWarnings: string[];
  }> {
    const vehicle = await this.assertVehicleOwned(
      organizationId,
      dto.vehicleId,
    );
    const driver = await this.assertDriverOwned(organizationId, dto.driverId);
    const stopClientIds = dto.stops.map((stop) => stop.clientId);
    assertVehicleFleetAllowed(vehicle, stopClientIds);
    assertDriverFleetAllowed(driver, stopClientIds);
    if (dto.disposalSiteId) {
      await this.assertDisposalSiteOwned(organizationId, dto.disposalSiteId);
    }
    if (dto.zoneId) {
      await this.assertZoneOwned(organizationId, dto.zoneId);
    }
    await this.assertStopWasteTypes(organizationId, dto.startDate, dto.stops);
    const fixedRoute = await this.fixedRouteRepository.create(
      organizationId,
      dto,
    );

    const { recipients: crewRecips, skipped } = crewRecipients(fixedRoute.crew);
    const notification = await this.assignmentNotifications.notify(
      [...driverRecipient(driver), ...crewRecips],
      skipped,
      {
        kind: 'RUTA_FIJA',
        change: 'ASIGNACION',
        reference: fixedRoute.name,
        vehiclePlate: vehicle.plate,
        previousVehiclePlate: null,
        driverName: driver.name,
        serviceDate: null,
        pickupTime: null,
        clientName: null,
        weekdays: fixedRoute.weekdays,
        crew: fixedRoute.crew.map((c) => ({ name: c.name, role: c.role })),
        reason: null,
      },
    );

    return {
      fixedRoute,
      notification,
      contractWarnings: await this.contractWarnings(organizationId, fixedRoute),
    };
  }

  async findAll(
    organizationId: string,
    filters: FixedRouteFilters,
  ): Promise<FixedRoute[]> {
    const search = filters.search?.trim();
    const clientIds =
      search && this.clientDirectory
        ? await this.clientDirectory.findClientIdsBySearch(
            organizationId,
            search,
          )
        : [];
    return this.fixedRouteRepository.findAll(organizationId, {
      ...filters,
      search: search || undefined,
      clientIds: clientIds.length > 0 ? clientIds : undefined,
    });
  }

  private async findOwned(id: string, organizationId: string) {
    const fixedRoute = await this.fixedRouteRepository.findById(id);

    if (!fixedRoute || fixedRoute.organizationId !== organizationId) {
      throw new NotFoundException('Fixed route not found');
    }

    return fixedRoute;
  }

  findOne(id: string, organizationId: string) {
    return this.findOwned(id, organizationId);
  }

  async update(
    id: string,
    organizationId: string,
    dto: UpdateFixedRoute,
  ): Promise<{
    fixedRoute: FixedRoute;
    notification: AssignmentNotificationSummary;
    contractWarnings: string[];
  }> {
    const before = await this.findOwned(id, organizationId);

    let newVehicle: Vehicle | null = null;
    let newDriver: Driver | null = null;
    if (dto.vehicleId) {
      newVehicle = await this.assertVehicleOwned(organizationId, dto.vehicleId);
    }
    if (dto.driverId) {
      newDriver = await this.assertDriverOwned(organizationId, dto.driverId);
    }
    if (dto.disposalSiteId) {
      await this.assertDisposalSiteOwned(organizationId, dto.disposalSiteId);
    }
    if (dto.zoneId) {
      await this.assertZoneOwned(organizationId, dto.zoneId);
    }
    const nextStops: { clientId: string }[] = dto.stops ?? before.stops;
    const nextStopClientIds = nextStops.map((stop) => stop.clientId);
    const effectiveVehicle =
      newVehicle ??
      (dto.stops
        ? await this.vehicleRepository.findById(before.vehicleId)
        : null);
    const effectiveDriver =
      newDriver ??
      (dto.stops
        ? await this.driverRepository.findById(before.driverId)
        : null);
    if (effectiveVehicle) {
      assertVehicleFleetAllowed(effectiveVehicle, nextStopClientIds);
    }
    if (effectiveDriver) {
      assertDriverFleetAllowed(effectiveDriver, nextStopClientIds);
    }
    this.assertValidityRange(before, dto);
    if (dto.stops) {
      await this.assertStopWasteTypes(
        organizationId,
        dto.startDate !== undefined
          ? dto.startDate
          : (before.startDate?.toISOString().slice(0, 10) ?? null),
        dto.stops,
      );
      await this.assertRemovedStopsWithoutHistory(before, dto.stops);
    }

    let fixedRoute = await this.fixedRouteRepository.update(id, {
      vehicleId: dto.vehicleId,
      driverId: dto.driverId,
      disposalSiteId: dto.disposalSiteId,
      zoneId: dto.zoneId,
      name: dto.name,
      weekdays: dto.weekdays,
      startDate: dto.startDate,
      endDate: dto.endDate,
    });

    if (dto.stops) {
      try {
        fixedRoute = await this.fixedRouteRepository.replaceStops(
          id,
          dto.stops,
        );
      } catch (error) {
        if (error instanceof FixedRouteStopHasHistoryError) {
          throw new ConflictException(fixedRouteStopHasHistoryMessage([]));
        }
        throw error;
      }
    }

    if (dto.crew) {
      fixedRoute = await this.fixedRouteRepository.replaceCrew(id, dto.crew);
    }

    const notification = await this.notifyUpdate(
      before,
      fixedRoute,
      newVehicle,
      newDriver,
      Boolean(dto.crew),
    );

    return {
      fixedRoute,
      notification,
      contractWarnings: await this.contractWarnings(organizationId, fixedRoute),
    };
  }

  async contractWarnings(
    organizationId: string,
    route: FixedRoute,
  ): Promise<string[]> {
    if (route.clientId || !this.contractCoverage) return [];
    const clientIds = [...new Set(route.stops.map((stop) => stop.clientId))];
    if (clientIds.length === 0) return [];
    const windows = await this.contractCoverage.findContractWindows(
      organizationId,
      clientIds,
    );
    const from = (route.startDate ?? bogotaTodayDate())
      .toISOString()
      .slice(0, 10);
    const to = route.endDate ? route.endDate.toISOString().slice(0, 10) : null;
    const uncovered = clientIds.filter((clientId) =>
      rangeHasCoverageGap(windows.get(clientId), from, to),
    );
    if (uncovered.length === 0) return [];
    const names =
      (await this.clientDirectory?.findClientNames(uncovered)) ?? {};
    return uncovered.map(
      (clientId) =>
        `El cliente ${names[clientId] ?? clientId} no tiene contrato vigente en todo el rango de la ruta; los días fuera de vigencia no generarán servicio.`,
    );
  }

  private async assertRemovedStopsWithoutHistory(
    before: FixedRoute,
    stops: { clientId: string }[],
  ): Promise<void> {
    const nextClientIds = new Set(stops.map((stop) => stop.clientId));
    const removed = before.stops.filter(
      (stop) => !nextClientIds.has(stop.clientId),
    );
    if (removed.length === 0) return;
    const withHistory = new Set(
      await this.fixedRouteRepository.findStopIdsWithHistory(
        removed.map((stop) => stop.id),
      ),
    );
    const blockedClientIds = removed
      .filter((stop) => withHistory.has(stop.id))
      .map((stop) => stop.clientId);
    if (blockedClientIds.length === 0) return;
    const names = this.clientDirectory
      ? await this.clientDirectory.findClientNames(blockedClientIds)
      : {};
    throw new ConflictException(
      fixedRouteStopHasHistoryMessage(
        blockedClientIds.map((clientId) => names[clientId] ?? 'un cliente'),
      ),
    );
  }

  private assertValidityRange(before: FixedRoute, dto: UpdateFixedRoute) {
    const startDate =
      dto.startDate !== undefined
        ? dto.startDate
        : (before.startDate?.toISOString().slice(0, 10) ?? null);
    const endDate =
      dto.endDate !== undefined
        ? dto.endDate
        : (before.endDate?.toISOString().slice(0, 10) ?? null);
    if (startDate && endDate && endDate < startDate) {
      throw new BadRequestException(
        'La fecha de fin no puede ser anterior a la de inicio.',
      );
    }
  }

  private async notifyUpdate(
    before: FixedRoute,
    after: FixedRoute,
    newVehicle: Vehicle | null,
    newDriver: Driver | null,
    crewReplaced: boolean,
  ): Promise<AssignmentNotificationSummary> {
    const vehicleChanged = after.vehicleId !== before.vehicleId;
    const driverChanged = after.driverId !== before.driverId;

    const beforeCrewByDoc = new Map(
      before.crew.map((member) => [member.documentNumber, member]),
    );
    const afterCrewByDoc = new Map(
      after.crew.map((member) => [member.documentNumber, member]),
    );
    const addedCrew = crewReplaced
      ? after.crew.filter(
          (member) => !beforeCrewByDoc.has(member.documentNumber),
        )
      : [];
    const removedCrew = crewReplaced
      ? before.crew.filter(
          (member) => !afterCrewByDoc.has(member.documentNumber),
        )
      : [];

    if (
      !vehicleChanged &&
      !driverChanged &&
      addedCrew.length === 0 &&
      removedCrew.length === 0
    ) {
      return emptyNotificationSummary();
    }

    const vehicle =
      newVehicle ?? (await this.vehicleRepository.findById(after.vehicleId));
    const previousVehicle = vehicleChanged
      ? await this.vehicleRepository.findById(before.vehicleId)
      : null;
    const currentDriver =
      newDriver ??
      (driverChanged
        ? null
        : await this.driverRepository.findById(after.driverId));

    const summaries: AssignmentNotificationSummary[] = [];

    if (driverChanged && newDriver) {
      const { recipients: addedRecipients, skipped } =
        crewRecipients(addedCrew);
      summaries.push(
        await this.assignmentNotifications.notify(
          [...driverRecipient(newDriver), ...addedRecipients],
          skipped,
          {
            kind: 'RUTA_FIJA',
            change: 'ASIGNACION',
            reference: after.name,
            vehiclePlate: vehicle?.plate ?? null,
            previousVehiclePlate: null,
            driverName: newDriver.name,
            serviceDate: null,
            pickupTime: null,
            clientName: null,
            weekdays: after.weekdays,
            crew: after.crew.map((c) => ({ name: c.name, role: c.role })),
            reason: null,
          },
        ),
      );
    } else if (addedCrew.length > 0) {
      const { recipients: addedRecipients, skipped } =
        crewRecipients(addedCrew);
      summaries.push(
        await this.assignmentNotifications.notify(addedRecipients, skipped, {
          kind: 'RUTA_FIJA',
          change: 'ASIGNACION',
          reference: after.name,
          vehiclePlate: vehicle?.plate ?? null,
          previousVehiclePlate: null,
          driverName: currentDriver?.name ?? null,
          serviceDate: null,
          pickupTime: null,
          clientName: null,
          weekdays: after.weekdays,
          crew: after.crew.map((c) => ({ name: c.name, role: c.role })),
          reason: null,
        }),
      );
    }

    if (!driverChanged && vehicleChanged && currentDriver) {
      summaries.push(
        await this.assignmentNotifications.notify(
          driverRecipient(currentDriver),
          [],
          {
            kind: 'RUTA_FIJA',
            change: 'REASIGNACION',
            reference: after.name,
            vehiclePlate: vehicle?.plate ?? null,
            previousVehiclePlate: previousVehicle?.plate ?? null,
            driverName: currentDriver.name,
            serviceDate: null,
            pickupTime: null,
            clientName: null,
            weekdays: after.weekdays,
            crew: after.crew.map((c) => ({ name: c.name, role: c.role })),
            reason: null,
          },
        ),
      );
    }

    const removed: AssignmentRecipient[] = [];
    if (driverChanged) {
      const oldDriver = await this.driverRepository.findById(before.driverId);
      if (oldDriver) removed.push(...driverRecipient(oldDriver));
    }
    removed.push(...crewRecipients(removedCrew).recipients);

    if (removed.length > 0) {
      summaries.push(
        await this.assignmentNotifications.notify(removed, [], {
          kind: 'RUTA_FIJA',
          change: 'DESASIGNACION',
          reference: before.name,
          vehiclePlate: (previousVehicle ?? vehicle)?.plate ?? null,
          previousVehiclePlate: null,
          driverName: null,
          serviceDate: null,
          pickupTime: null,
          clientName: null,
          weekdays: before.weekdays,
          crew: [],
          reason: null,
        }),
      );
    }

    return mergeNotificationSummaries(summaries);
  }

  async remove(id: string, organizationId: string) {
    await this.findOwned(id, organizationId);
    return this.fixedRouteRepository.remove(id);
  }

  async setActive(id: string, organizationId: string, isActive: boolean) {
    await this.findOwned(id, organizationId);
    return this.fixedRouteRepository.setActive(id, isActive);
  }

  private async assertVehicleOwned(
    organizationId: string,
    vehicleId: string,
  ): Promise<Vehicle> {
    const vehicle = await this.vehicleRepository.findById(vehicleId);

    if (!vehicle || vehicle.organizationId !== organizationId) {
      throw new BadRequestException('Vehicle not found');
    }
    return vehicle;
  }

  private async assertDisposalSiteOwned(
    organizationId: string,
    disposalSiteId: string,
  ) {
    const site = await this.disposalSiteRepository.findById(disposalSiteId);

    if (!site || site.organizationId !== organizationId) {
      throw new BadRequestException('Disposal site not found');
    }
  }

  private async assertZoneOwned(organizationId: string, zoneId: string) {
    const zone = await this.zoneRepository.findById(zoneId);

    if (!zone || zone.organizationId !== organizationId || zone.deletedAt) {
      throw new BadRequestException('Zone not found');
    }
  }

  private async assertDriverOwned(
    organizationId: string,
    driverId: string,
  ): Promise<Driver> {
    const driver = await this.driverRepository.findById(driverId);

    if (!driver || driver.organizationId !== organizationId) {
      throw new BadRequestException('Driver not found');
    }
    return driver;
  }
}
