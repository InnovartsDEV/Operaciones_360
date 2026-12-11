import {
  BadRequestException,
  ConflictException,
  HttpException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  type OnApplicationBootstrap,
  Optional,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  DISPOSAL_ENTRY_BELOW_TARE_MESSAGE,
  DELIVERY_WINDOW_VEHICLE_IN_PLANT_MESSAGE,
  disposalOverCapacityMessage,
  exceedsVehicleMaxLoad,
  vehicleMaxLoadKg,
  DISPOSAL_EXIT_NOT_REQUIRED_MESSAGE,
  DISPOSAL_UNLOAD_ALREADY_CONFIRMED_MESSAGE,
  DISPOSAL_UNLOAD_PENDING_MESSAGE,
  HAZARDOUS_MANIFEST_MESSAGE,
  type AdjustAllocation,
  type DisposalUnloadSource,
  type DeclaredKgSource,
  type WeighingDeclaredKgSuggestion,
  type ClientArrivalResult,
  type CreateGenerator,
  type GeneratorRef,
  type CodeNameRef,
  type RegisterClientArrival,
  normalizePlate,
  parkEntryTypeOf,
  sortParkEntryTypes,
  sumToKg,
  tripRequiresUnloadConfirmation,
  type ParkEntryType,
  vehicleNeedsTare,
  type KgTotal,
  type DisposalTrip as DisposalTripView,
  type DisposalTripListQuery,
  type RegisterEntry,
  type RegisterExit,
  type ScaleReading,
  type ScheduledServiceWeighingInfo,
  type WeighingTripDetail,
  type WeighingTripService,
  type WeighingVehicle,
  type WeighingWasteTypeOption,
} from '@repo/shared';
import { AuditLogService } from '../../../core/audit/application/audit-log.service';
import { VehiclesService } from '../../../tms/vehicles/application/vehicles.service';
import {
  SERVICE_COMPLETION_PORT,
  type ServiceCompletionPort,
  type ServiceCompletionReason,
} from '../../../tms/domain/ports/service-completion.port';
import {
  CLIENT_DIRECTORY_PORT,
  type ClientDirectoryPort,
  type DirectoryClient,
} from '../../../tms/domain/ports/client-directory.port';
import {
  WASTE_TREATMENT_CATALOG_PORT,
  type CatalogTreatment,
  type WasteTreatmentCatalogPort,
} from '../../../tms/domain/ports/waste-treatment-catalog.port';
import {
  SCHEDULED_SERVICE_REPOSITORY,
  type ScheduledServiceRepositoryPort,
} from '../../../tms/fixed-routes/domain/ports/scheduled-service.repository.port';
import type { ScheduledService } from '../../../tms/fixed-routes/domain/entities/scheduled-service.entity';
import { parseServiceDate } from '../../../tms/fixed-routes/domain/parse-service-date';
import {
  CLIENT_WASTE_TYPES_PORT,
  type ClientWasteTypesPort,
} from '../../../tms/domain/ports/client-waste-types.port';
import {
  findServiceWasteTypes,
  findWasteEligibilityError,
  plannedWasteTypeIdsOf,
} from '../../../tms/domain/waste-eligibility';
import { bogotaToday } from '../../../tms/driver-portal/domain/driver-kpis';
import type { DisposalTrip } from '../domain/entities/disposal-trip.entity';
import {
  DISPOSAL_TRIP_REPOSITORY,
  DisposalTripConflictError,
  type DisposalTripEntryToCreate,
  type DisposalTripRepositoryPort,
  type WeighingScaleRecord,
  type WeighingVehicleRecord,
} from '../domain/ports/disposal-trip.repository.port';
import {
  computeNetWeight,
  dischargedWasteTypeIds,
  findCoverageIssue,
  type CoverageIssue,
} from '../domain/weighing-rules';
import {
  resolveDeclaredKg,
  suggestDeclaredKg,
  type DeclaredKgInput,
} from '../domain/net-weight-allocation';
import {
  planAllocationAdjustment,
  type AllocationAdjustmentIssue,
} from '../domain/allocation-adjustment';
import { ClientGeneratorsService } from '../../../tms/fleets/client-generators/application/client-generators.service';
import { DeliveryWindowsService } from '../../../tms/scheduled-services/application/delivery-windows.service';

const FUTURE_TOLERANCE_MS = 5 * 60 * 1000;
const BOGOTA_UTC_OFFSET_MS = 5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

function toIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function weighingEligibilityDate(serviceDate: string): string {
  const today = toIsoDate(bogotaToday(new Date()));
  return serviceDate > today ? serviceDate : today;
}

type ResolvedEntry = Omit<
  DisposalTripEntryToCreate,
  'declaredKg' | 'declaredKgSource'
>;

type DeclaredKgOverride = {
  scheduledServiceId: string;
  wasteTypeId: string;
  suggestedKg: number | null;
  suggestedSource: DeclaredKgSource | null;
  declaredKg: number;
};

function distinct(values: (string | null | undefined)[]): string[] {
  return [...new Set(values.filter((value): value is string => !!value))];
}

function toWeighingVehicle(vehicle: WeighingVehicleRecord): WeighingVehicle {
  return {
    id: vehicle.id,
    plate: vehicle.plate,
    name: vehicle.name,
    requiresExitWeighing: vehicle.requiresExitWeighing,
    tareWeight: vehicle.tareWeight,
  };
}

function serviceReference(service: ScheduledService): string {
  return service.serviceNumber ?? service.label ?? service.id;
}

export function toDisposalTripView(
  trip: DisposalTrip,
  clientNames: Record<string, string> = {},
  disposalSites: Record<string, CodeNameRef> = {},
  entryTypeByService: ReadonlyMap<string, ParkEntryType> = new Map(),
  pendingEntryTypes: ParkEntryType[] = [],
): DisposalTripView {
  const siteOf = (id: string | null): CodeNameRef | null =>
    id ? (disposalSites[id] ?? null) : null;
  const typeOf = (serviceId: string): ParkEntryType | null =>
    entryTypeByService.get(serviceId) ?? null;
  const parkEntryTypes =
    trip.entries.length > 0
      ? sortParkEntryTypes(
          trip.entries
            .map((entry) => typeOf(entry.scheduledServiceId))
            .filter((type): type is ParkEntryType => type !== null),
        )
      : pendingEntryTypes;
  const tripSites = distinct(trip.entries.map((entry) => entry.disposalSiteId))
    .map((id) => siteOf(id))
    .filter((site): site is CodeNameRef => site !== null);
  return {
    id: trip.id,
    organizationId: trip.organizationId,
    vehicleId: trip.vehicleId,
    plate: trip.plate,
    driverId: trip.driverId,
    driverName: null,
    disposalSites: tripSites,
    serviceDate: toIsoDate(trip.serviceDate),
    tripNumber: trip.tripNumber,
    ticketNumber: trip.ticketNumber,
    status: trip.status,
    entryScaleId: trip.entryScaleId,
    entryWeight: trip.entryWeight,
    entryAt: trip.entryAt ? trip.entryAt.toISOString() : null,
    entryByMemberId: trip.entryByMemberId,
    exitScaleId: trip.exitScaleId,
    exitWeight: trip.exitWeight,
    exitAt: trip.exitAt ? trip.exitAt.toISOString() : null,
    exitByMemberId: trip.exitByMemberId,
    netWeight: trip.netWeight,
    tareWeight: trip.tareWeight,
    netWeightMethod: trip.netWeightMethod,
    unloadedAt: trip.unloadedAt ? trip.unloadedAt.toISOString() : null,
    unloadedSource: trip.unloadedSource,
    unloadConfirmationRequired: tripRequiresUnloadConfirmation(
      trip.entries.map((entry) => entry.disposalSiteRequiresUnloadConfirmation),
    ),
    observations: trip.observations,
    servedRequestsCount: trip.servedRequestsCount,
    dateReviewNeeded: trip.dateReviewNeeded,
    createdAt: trip.createdAt.toISOString(),
    updatedAt: trip.updatedAt.toISOString(),
    parkEntryTypes,
    entries: trip.entries.map((entry) => ({
      id: entry.id,
      tripId: entry.tripId,
      scheduledServiceId: entry.scheduledServiceId,
      parkEntryType: typeOf(entry.scheduledServiceId),
      clientId: entry.clientId,
      clientName: entry.clientId ? (clientNames[entry.clientId] ?? null) : null,
      generatorName: entry.generatorName,
      generatorDocument: entry.generatorDocument,
      wasteTypeId: entry.wasteTypeId,
      originId: entry.originId,
      originAddress: entry.originAddress,
      treatmentId: entry.treatmentId,
      disposalSite: siteOf(entry.disposalSiteId),
      manifestNumber: entry.manifestNumber,
      declaredKg: entry.declaredKg,
      declaredKgSource: entry.declaredKgSource,
      allocatedNetWeight: entry.allocatedNetWeight,
      createdAt: entry.createdAt.toISOString(),
    })),
  };
}

function allocationIssueException(
  issue: AllocationAdjustmentIssue,
): HttpException {
  switch (issue.kind) {
    case 'TRIP_NOT_FINALIZED':
      return new ConflictException(
        'Solo se puede ajustar el reparto de un viaje finalizado.',
      );
    case 'NET_WEIGHT_MISSING':
      return new ConflictException(
        'El viaje no tiene peso neto, no se puede repartir.',
      );
    case 'NO_ENTRIES':
      return new ConflictException('El viaje no tiene residuos registrados.');
    case 'UNKNOWN_ENTRY':
      return new BadRequestException(
        'Uno de los residuos no pertenece a este viaje.',
      );
    case 'DUPLICATE_ENTRY':
      return new BadRequestException('Un residuo aparece más de una vez.');
    case 'INVALID_KG':
      return new BadRequestException(
        'Los kg asignados deben ser mayores a cero.',
      );
    case 'MISSING_ENTRY':
      return new BadRequestException(
        'Indica los kg asignados de todos los residuos del viaje.',
      );
    case 'SUM_MISMATCH':
      return new BadRequestException(
        `La suma asignada (${issue.actualKg} kg) debe ser igual al peso neto del viaje (${issue.expectedKg} kg).`,
      );
    case 'NO_CHANGES':
      return new BadRequestException(
        'Los kg asignados no cambiaron, no hay nada que ajustar.',
      );
  }
}

@Injectable()
export class DisposalTripsService implements OnApplicationBootstrap {
  constructor(
    @Inject(DISPOSAL_TRIP_REPOSITORY)
    private readonly disposalTrips: DisposalTripRepositoryPort,
    @Inject(SCHEDULED_SERVICE_REPOSITORY)
    private readonly scheduledServices: ScheduledServiceRepositoryPort,
    @Inject(CLIENT_DIRECTORY_PORT)
    private readonly clientDirectory: ClientDirectoryPort,
    @Inject(WASTE_TREATMENT_CATALOG_PORT)
    private readonly treatmentCatalog: WasteTreatmentCatalogPort,
    private readonly auditLogService: AuditLogService,
    @Optional()
    @Inject(CLIENT_WASTE_TYPES_PORT)
    private readonly clientWasteTypes?: ClientWasteTypesPort,
    @Optional()
    @Inject(SERVICE_COMPLETION_PORT)
    private readonly serviceCompletion?: ServiceCompletionPort,
    @Optional()
    private readonly vehicles?: VehiclesService,
    @Optional()
    private readonly clientGenerators?: ClientGeneratorsService,
    @Optional()
    private readonly deliveryWindows?: DeliveryWindowsService,
  ) {}

  async findClientWasteTypeOptions(
    organizationId: string,
    clientId: string,
    serviceDate: string,
    plannedWasteTypeIds: string[] = [],
  ): Promise<WeighingWasteTypeOption[]> {
    if (!this.clientWasteTypes) return [];
    const wasteTypes = await findServiceWasteTypes(
      this.clientWasteTypes,
      organizationId,
      clientId,
      weighingEligibilityDate(serviceDate),
      plannedWasteTypeIds,
    );
    if (wasteTypes.length === 0) return [];
    const treatments = await this.treatmentCatalog.findTreatmentsByWasteTypes(
      organizationId,
      wasteTypes.map((wasteType) => wasteType.id),
    );
    return wasteTypes.map((wasteType) => ({
      ...wasteType,
      treatments: treatments[wasteType.id] ?? [],
    }));
  }

  private async assertEntriesEligible(
    organizationId: string,
    services: ScheduledService[],
    entries: ResolvedEntry[],
  ): Promise<void> {
    if (!this.clientWasteTypes) return;
    const serviceById = new Map(
      services.map((service) => [service.id, service]),
    );
    const groups = new Map<
      string,
      {
        clientId: string;
        serviceDate: string;
        wasteTypeIds: string[];
        plannedWasteTypeIds: string[];
      }
    >();
    for (const entry of entries) {
      if (!entry.clientId) continue;
      const service = serviceById.get(entry.scheduledServiceId);
      if (!service) continue;
      const serviceDate = weighingEligibilityDate(
        service.serviceDate.toISOString().slice(0, 10),
      );
      const key = `${entry.clientId}|${serviceDate}`;
      const group = groups.get(key) ?? {
        clientId: entry.clientId,
        serviceDate,
        wasteTypeIds: [],
        plannedWasteTypeIds: [],
      };
      group.wasteTypeIds.push(entry.wasteTypeId);
      if (service.clientId === entry.clientId) {
        group.plannedWasteTypeIds.push(...plannedWasteTypeIdsOf(service));
      }
      groups.set(key, group);
    }
    for (const group of groups.values()) {
      const error = await findWasteEligibilityError(
        this.clientWasteTypes,
        organizationId,
        group.clientId,
        group.serviceDate,
        distinct(group.wasteTypeIds),
        distinct(group.plannedWasteTypeIds),
      );
      if (error) throw new BadRequestException(error);
    }
  }

  async list(
    organizationId: string,
    query: DisposalTripListQuery,
  ): Promise<DisposalTripView[]> {
    const today = bogotaToday(new Date());
    const trips = await this.disposalTrips.findMany({
      organizationId,
      serviceDate: query.date ? parseServiceDate(query.date) : today,
      includeOpen: !query.date,
      ...(query.date
        ? {}
        : {
            exitedFrom: new Date(today.getTime() + BOGOTA_UTC_OFFSET_MS),
            exitedTo: new Date(today.getTime() + BOGOTA_UTC_OFFSET_MS + DAY_MS),
          }),
      status: query.status,
      plate: query.plate,
    });
    return this.toViews(organizationId, trips);
  }

  async toViews(
    organizationId: string,
    trips: DisposalTrip[],
  ): Promise<DisposalTripView[]> {
    const clientIds = distinct(
      trips.flatMap((trip) => trip.entries.map((entry) => entry.clientId)),
    );
    const siteIds = distinct(
      trips.flatMap((trip) =>
        trip.entries.map((entry) => entry.disposalSiteId),
      ),
    );
    const enteredServiceIds = distinct(
      trips.flatMap((trip) =>
        trip.entries.map((entry) => entry.scheduledServiceId),
      ),
    );
    const pendingTrips = trips.filter(
      (trip) =>
        trip.status === 'PENDIENTE_INGRESO' && trip.entries.length === 0,
    );
    const driverIds = distinct(trips.map((trip) => trip.driverId));
    const [clients, sites, enteredServices, pendingServices, driverNames] =
      await Promise.all([
        clientIds.length > 0
          ? this.clientDirectory.findOrganizationClients(
              organizationId,
              clientIds,
            )
          : Promise.resolve({} as Record<string, DirectoryClient>),
        siteIds.length > 0
          ? this.disposalTrips.findDisposalSites(organizationId, siteIds)
          : Promise.resolve({} as Record<string, CodeNameRef>),
        enteredServiceIds.length > 0
          ? this.scheduledServices.findByIds(organizationId, enteredServiceIds)
          : Promise.resolve([] as ScheduledService[]),
        Promise.all(
          pendingTrips.map((trip) => this.tripServices(organizationId, trip)),
        ),
        driverIds.length > 0
          ? this.disposalTrips.findDriverNames(organizationId, driverIds)
          : Promise.resolve({} as Record<string, string>),
      ]);
    const names = Object.fromEntries(
      Object.values(clients).map((client) => [client.id, client.name]),
    );
    const entryTypeByService = new Map(
      enteredServices.map((service) => [service.id, parkEntryTypeOf(service)]),
    );
    const pendingTypesByTrip = new Map(
      pendingTrips.map((trip, index) => [
        trip.id,
        sortParkEntryTypes(pendingServices[index].map(parkEntryTypeOf)),
      ]),
    );
    return trips.map((trip) => ({
      ...toDisposalTripView(
        trip,
        names,
        sites,
        entryTypeByService,
        pendingTypesByTrip.get(trip.id) ?? [],
      ),
      driverName: trip.driverId ? (driverNames[trip.driverId] ?? null) : null,
    }));
  }

  private readonly logger = new Logger(DisposalTripsService.name);

  async getDetail(
    organizationId: string,
    tripId: string,
  ): Promise<WeighingTripDetail> {
    const trip = await this.findTrip(organizationId, tripId);
    const vehicle = await this.disposalTrips.findVehicle(
      organizationId,
      trip.vehicleId,
    );
    if (!vehicle) throw new NotFoundException('Vehículo no encontrado.');
    return this.buildDetail(organizationId, trip, vehicle);
  }

  async getWeighingInfoForService(
    organizationId: string,
    scheduledServiceId: string,
  ): Promise<ScheduledServiceWeighingInfo | null> {
    const trip = await this.disposalTrips.findFinalizedByScheduledService(
      organizationId,
      scheduledServiceId,
    );
    if (!trip) return null;
    const manifestNumber =
      trip.entries.find(
        (entry) =>
          entry.scheduledServiceId === scheduledServiceId &&
          entry.manifestNumber,
      )?.manifestNumber ?? null;
    return {
      tripId: trip.id,
      tripNumber: trip.tripNumber,
      ticketNumber: trip.ticketNumber,
      plate: trip.plate,
      entryWeight: trip.entryWeight,
      exitWeight: trip.exitWeight,
      netWeight: trip.netWeight,
      tareWeight: trip.tareWeight,
      netWeightMethod: trip.netWeightMethod,
      entryAt: trip.entryAt ? trip.entryAt.toISOString() : null,
      exitAt: trip.exitAt ? trip.exitAt.toISOString() : null,
      servedRequestsCount: trip.servedRequestsCount,
      tripServicesCount: distinct(
        trip.entries.map((entry) => entry.scheduledServiceId),
      ).length,
      manifestNumber,
      wasteTypeIds: distinct(
        trip.entries
          .filter((entry) => entry.scheduledServiceId === scheduledServiceId)
          .map((entry) => entry.wasteTypeId),
      ),
    };
  }

  async ensureOpenTrip(
    organizationId: string,
    vehicleId: string,
    serviceDate: Date = bogotaToday(new Date()),
  ): Promise<DisposalTrip | null> {
    const vehicle = await this.disposalTrips.findVehicle(
      organizationId,
      vehicleId,
    );
    if (!vehicle) return null;
    const pending = (
      await this.scheduledServices.findByVehicleForTrip(
        organizationId,
        vehicle.id,
        serviceDate,
      )
    ).filter((service) => service.status === 'PENDIENTE_INGRESO');
    if (pending.length === 0) return null;
    const driverIds = distinct(pending.map((service) => service.driverId));
    return this.disposalTrips.takeOpenTrip({
      organizationId,
      vehicleId: vehicle.id,
      plate: normalizePlate(vehicle.plate),
      serviceDate,
      driverId: driverIds.length === 1 ? driverIds[0] : null,
    });
  }

  async registerClientArrival(
    organizationId: string,
    input: RegisterClientArrival,
    actorUserId: string,
  ): Promise<ClientArrivalResult> {
    const vehicle = await this.disposalTrips.findVehicle(
      organizationId,
      input.vehicleId,
    );
    if (!vehicle) throw new NotFoundException('Vehículo no encontrado.');
    const now = new Date();
    const today = bogotaToday(now);
    const openTrip = await this.disposalTrips.findOpenTripByVehicle(
      organizationId,
      vehicle.id,
    );
    if (openTrip?.status === 'EN_PLANTA') {
      throw new ConflictException(DELIVERY_WINDOW_VEHICLE_IN_PLANT_MESSAGE);
    }
    const [due, tripServices, window] = await Promise.all([
      this.scheduledServices.findClientDeliveriesDue(
        organizationId,
        vehicle.id,
        today,
      ),
      this.scheduledServices.findByVehicleForTrip(
        organizationId,
        vehicle.id,
        today,
      ),
      this.deliveryWindows
        ? this.deliveryWindows.findVigenteForVehicle(
            organizationId,
            vehicle.id,
            toIsoDate(today),
          )
        : Promise.resolve(null),
    ]);
    const arrived = tripServices.some(
      (service) =>
        service.isClientDelivery && service.status === 'PENDIENTE_INGRESO',
    );
    if (arrived) {
      throw new BadRequestException('La llegada ya fue registrada.');
    }
    if (due.length === 0 && !window) {
      throw new BadRequestException(
        'No hay entrega programada para este vehículo.',
      );
    }
    const manifestNumber = input.manifestNumber?.trim() || null;
    const windowArrival =
      window && this.deliveryWindows
        ? await this.deliveryWindows.createArrivalService({
            window,
            at: now,
            userId: actorUserId,
            manifestNumber,
          })
        : null;
    const serviceIds =
      due.length > 0
        ? await this.scheduledServices.registerClientArrival({
            organizationId,
            serviceIds: due.map((service) => service.id),
            userId: actorUserId,
            manifestNumber,
            at: now,
          })
        : [];
    if (windowArrival) serviceIds.push(windowArrival.serviceId);
    if (serviceIds.length === 0) {
      throw new BadRequestException('La llegada ya fue registrada.');
    }
    const trip = await this.ensureOpenTrip(organizationId, vehicle.id, today);
    if (!trip) {
      throw new ConflictException('No se pudo abrir el viaje de báscula.');
    }
    await this.auditLogService.record({
      action: 'disposalTrip.clientArrivalRegistered',
      entityType: 'DisposalTrip',
      entityId: trip.id,
      organizationId,
      actorUserId,
      requestId: null,
      ipAddress: null,
      userAgent: null,
      metadata: {
        body: {
          plate: trip.plate,
          serviceIds,
          manifestNumber,
          deliveryWindowId: window?.id ?? null,
          outsideWindow: windowArrival?.outsideWindow ?? false,
        },
      },
    });
    return { tripId: trip.id, serviceIds };
  }

  async ensureOpenTripSafely(
    organizationId: string,
    vehicleId: string,
  ): Promise<void> {
    try {
      await this.ensureOpenTrip(organizationId, vehicleId);
    } catch (error) {
      this.logger.error(
        `No se pudo crear el viaje de báscula del vehículo ${vehicleId}`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  async onApplicationBootstrap(): Promise<void> {
    try {
      const created = await this.backfillOpenTrips();
      if (created > 0) {
        this.logger.log(`Viajes de báscula creados al iniciar: ${created}`);
      }
    } catch (error) {
      this.logger.error(
        'No se pudieron crear los viajes de báscula pendientes',
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  async backfillOpenTrips(): Promise<number> {
    const awaiting = await this.disposalTrips.findVehiclesAwaitingTrip();
    const seen = new Set<string>();
    let created = 0;
    for (const item of awaiting) {
      const key = `${item.organizationId}:${item.vehicleId}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const trip = await this.ensureOpenTrip(
        item.organizationId,
        item.vehicleId,
      );
      if (trip) created += 1;
    }
    return created;
  }

  readScale(): Promise<ScaleReading> {
    return Promise.reject(
      new ServiceUnavailableException(
        'La lectura automática de la báscula no está disponible. Digita el peso manualmente.',
      ),
    );
  }

  async registerEntry(
    organizationId: string,
    tripId: string,
    input: RegisterEntry,
    actorUserId: string,
  ): Promise<DisposalTripView> {
    const trip = await this.findTrip(organizationId, tripId);
    if (trip.status !== 'PENDIENTE_INGRESO') {
      throw new ConflictException(
        'El ingreso de este viaje ya fue registrado.',
      );
    }
    const vehicle = await this.disposalTrips.findVehicle(
      organizationId,
      trip.vehicleId,
    );
    if (!vehicle) throw new NotFoundException('Vehículo no encontrado.');
    const usesTare =
      !vehicle.requiresExitWeighing && !vehicleNeedsTare(vehicle);
    const tareWeight = usesTare ? vehicle.tareWeight : null;
    const netWeight =
      tareWeight !== null ? computeNetWeight(input.weight, tareWeight) : null;
    if (netWeight !== null && netWeight < 0) {
      throw new BadRequestException(DISPOSAL_ENTRY_BELOW_TARE_MESSAGE);
    }
    const scale = await this.resolveScale(
      organizationId,
      input.scaleId,
      input.weight,
    );
    const overCapacity = await this.checkVehicleMaxLoad(
      organizationId,
      trip.vehicleId,
      netWeight,
      input.confirmOverCapacity === true,
    );

    const services = await this.tripServices(organizationId, trip);
    if (services.length === 0) {
      throw new ConflictException(
        'El viaje no tiene servicios pendientes de ingreso.',
      );
    }

    const issue = findCoverageIssue(services, input.entries);
    if (issue) {
      throw new BadRequestException(
        await this.coverageMessage(organizationId, services, issue),
      );
    }

    const entries = await this.resolveEntries(
      organizationId,
      services,
      input.entries,
    );
    await this.assertEntriesEligible(organizationId, services, entries);
    const hazardousIds = new Set(
      await this.disposalTrips.findHazardousWasteTypeIds(
        organizationId,
        entries.map((entry) => entry.wasteTypeId),
      ),
    );
    if (
      entries.some(
        (entry) => hazardousIds.has(entry.wasteTypeId) && !entry.manifestNumber,
      )
    ) {
      throw new BadRequestException(`${HAZARDOUS_MANIFEST_MESSAGE}.`);
    }
    const { entries: entriesWithKg, overrides } = await this.withDeclaredKg(
      organizationId,
      services,
      entries,
      input.entries,
    );
    const [memberId, declaredWeight] = await Promise.all([
      this.disposalTrips.findMemberId(organizationId, actorUserId),
      this.declaredWeightOf(organizationId, services),
    ]);
    const serviceIds = services.map((service) => service.id);
    const siteFlags = await this.disposalTrips.findDisposalSiteUnloadFlags(
      organizationId,
      entriesWithKg.flatMap((entry) =>
        entry.disposalSiteId ? [entry.disposalSiteId] : [],
      ),
    );
    const unloadConfirmationRequired = tripRequiresUnloadConfirmation(
      entriesWithKg.map((entry) =>
        entry.disposalSiteId ? (siteFlags[entry.disposalSiteId] ?? null) : null,
      ),
    );
    const finalizeWithoutUnload = usesTare && !unloadConfirmationRequired;

    let updated: DisposalTrip;
    try {
      updated = await this.disposalTrips.registerEntry({
        tripId: trip.id,
        organizationId,
        serviceIds,
        scaleId: scale.id,
        weight: input.weight,
        entryAt: new Date(),
        memberId,
        observations: input.observations ?? null,
        servedRequestsCount: services.length,
        entries: entriesWithKg,
        tareWeight,
        netWeight,
        netWeightMethod: usesTare ? 'ENTRADA_TARA' : 'ENTRADA_SALIDA',
        finalizeWithoutUnload,
      });
    } catch (error) {
      if (error instanceof DisposalTripConflictError) {
        throw new ConflictException(error.message);
      }
      throw error;
    }

    await this.auditLogService.record({
      action: 'disposalTrip.entryRegistered',
      entityType: 'DisposalTrip',
      entityId: trip.id,
      organizationId,
      actorUserId,
      requestId: null,
      ipAddress: null,
      userAgent: null,
      metadata: {
        body: {
          plate: trip.plate,
          scaleId: scale.id,
          entryWeight: input.weight,
          declaredWeightKg: declaredWeight.kg,
          netWeightMethod: usesTare ? 'ENTRADA_TARA' : 'ENTRADA_SALIDA',
          unloadConfirmationRequired,
          ...(usesTare ? { tareWeight, netWeight } : {}),
          ...(overCapacity ? { overCapacityConfirmed: true } : {}),
          serviceIds,
          servedRequestsCount: services.length,
          manifests: entries.map((entry) => entry.manifestNumber),
          entries: entriesWithKg.map((entry) => ({
            scheduledServiceId: entry.scheduledServiceId,
            wasteTypeId: entry.wasteTypeId,
            treatmentId: entry.treatmentId,
            disposalSiteId: entry.disposalSiteId,
            declaredKg: entry.declaredKg,
            declaredKgSource: entry.declaredKgSource,
          })),
          ...(overrides.length > 0 ? { declaredKgOverrides: overrides } : {}),
        },
      },
    });

    if (updated.status === 'FINALIZADO') {
      await this.auditLogService.record({
        action: 'disposalTrip.finalizedOnEntry',
        entityType: 'DisposalTrip',
        entityId: trip.id,
        organizationId,
        actorUserId,
        requestId: null,
        ipAddress: null,
        userAgent: null,
        metadata: {
          body: {
            plate: trip.plate,
            entryWeight: input.weight,
            tareWeight,
            netWeight,
            netWeightMethod: updated.netWeightMethod,
          },
        },
      });
      await this.notifyServicesCompleted(updated, 'INGRESO_TARA_SIN_DESCARGA');
      await this.ensureOpenTripSafely(organizationId, updated.vehicleId);
    }

    const [view] = await this.toViews(organizationId, [updated]);
    return view;
  }

  async registerExit(
    organizationId: string,
    tripId: string,
    input: RegisterExit,
    actorUserId: string,
  ): Promise<DisposalTripView> {
    const trip = await this.findTrip(organizationId, tripId);
    if (trip.netWeightMethod === 'ENTRADA_TARA') {
      throw new ConflictException(DISPOSAL_EXIT_NOT_REQUIRED_MESSAGE);
    }
    if (trip.status !== 'EN_PLANTA' || trip.entryWeight === null) {
      throw new ConflictException(
        'Solo se puede registrar la salida de un viaje que está en planta.',
      );
    }
    const unloadConfirmationRequired = tripRequiresUnloadConfirmation(
      trip.entries.map((entry) => entry.disposalSiteRequiresUnloadConfirmation),
    );
    if (!trip.unloadedAt && unloadConfirmationRequired) {
      throw new ConflictException(DISPOSAL_UNLOAD_PENDING_MESSAGE);
    }
    const autoUnload = !trip.unloadedAt;
    const scale = await this.resolveScale(
      organizationId,
      input.scaleId,
      input.weight,
    );
    const netWeight = computeNetWeight(trip.entryWeight, input.weight);
    if (netWeight < 0) {
      throw new BadRequestException(
        'El peso de salida no puede ser mayor al peso de ingreso.',
      );
    }
    const overCapacity = await this.checkVehicleMaxLoad(
      organizationId,
      trip.vehicleId,
      netWeight,
      input.confirmOverCapacity === true,
    );
    const now = new Date();
    const exitAt = input.exitAt ? new Date(input.exitAt) : now;
    if (exitAt.getTime() > now.getTime() + FUTURE_TOLERANCE_MS) {
      throw new BadRequestException(
        'La fecha y hora de salida no puede ser futura.',
      );
    }
    const dateReviewNeeded =
      !!trip.entryAt && exitAt.getTime() < trip.entryAt.getTime();
    const memberId = await this.disposalTrips.findMemberId(
      organizationId,
      actorUserId,
    );

    let updated: DisposalTrip;
    try {
      updated = await this.disposalTrips.registerExit({
        tripId: trip.id,
        vehicleId: trip.vehicleId,
        organizationId,
        scaleId: scale.id,
        weight: input.weight,
        netWeight,
        exitAt,
        dateReviewNeeded,
        memberId,
        observations: input.observations ?? null,
        autoUnload,
      });
    } catch (error) {
      if (error instanceof DisposalTripConflictError) {
        throw new ConflictException(error.message);
      }
      throw error;
    }

    await this.auditLogService.record({
      action: 'disposalTrip.exitRegistered',
      entityType: 'DisposalTrip',
      entityId: trip.id,
      organizationId,
      actorUserId,
      requestId: null,
      ipAddress: null,
      userAgent: null,
      metadata: {
        body: {
          plate: trip.plate,
          scaleId: scale.id,
          exitWeight: input.weight,
          netWeight,
          exitAt: exitAt.toISOString(),
          dateReviewNeeded,
          unloadConfirmationRequired,
          ...(autoUnload ? { unloadedSource: 'SISTEMA' } : {}),
          ...(overCapacity ? { overCapacityConfirmed: true } : {}),
        },
      },
    });

    await this.notifyServicesCompleted(updated, 'SALIDA_BASCULA');
    await this.ensureOpenTripSafely(organizationId, updated.vehicleId);

    const [view] = await this.toViews(organizationId, [updated]);
    return view;
  }

  async adjustAllocation(
    organizationId: string,
    tripId: string,
    input: AdjustAllocation,
    actorUserId: string,
  ): Promise<DisposalTripView> {
    const trip = await this.findTrip(organizationId, tripId);
    const plan = planAllocationAdjustment(trip, input.entries);
    if (!plan.ok) throw allocationIssueException(plan.issue);

    let updated: DisposalTrip;
    try {
      updated = await this.disposalTrips.adjustAllocation({
        organizationId,
        tripId: trip.id,
        expectedUpdatedAt: trip.updatedAt,
        entries: plan.changes.map((change) => ({
          entryId: change.entryId,
          allocatedNetWeight: change.allocatedNetWeight,
        })),
      });
    } catch (error) {
      if (error instanceof DisposalTripConflictError) {
        throw new ConflictException(error.message);
      }
      throw error;
    }

    await this.auditLogService.record({
      action: 'disposalTrip.allocationAdjusted',
      entityType: 'DisposalTrip',
      entityId: trip.id,
      organizationId,
      actorUserId,
      requestId: null,
      ipAddress: null,
      userAgent: null,
      metadata: {
        body: {
          plate: trip.plate,
          ticketNumber: trip.ticketNumber,
          netWeight: trip.netWeight,
          reason: input.reason,
          entries: plan.changes,
        },
      },
    });

    await this.notifyServicesCompleted(updated, 'AJUSTE_REPARTO');

    const [view] = await this.toViews(organizationId, [updated]);
    return view;
  }

  private async notifyServicesCompleted(
    trip: DisposalTrip,
    reason: ServiceCompletionReason,
  ): Promise<void> {
    if (!this.serviceCompletion || trip.status !== 'FINALIZADO') return;
    const serviceIds = distinct(
      trip.entries.map((entry) => entry.scheduledServiceId),
    );
    if (serviceIds.length === 0) return;
    try {
      await this.serviceCompletion.onServicesCompleted({
        organizationId: trip.organizationId,
        serviceIds,
        tripId: trip.id,
        ticketNumber: trip.ticketNumber,
        reason,
      });
    } catch (error) {
      this.logger.error(
        `No se pudo notificar la finalización del viaje ${trip.id}`,
        error,
      );
    }
  }

  async confirmUnloadByScale(
    organizationId: string,
    tripId: string,
    actorUserId: string,
  ): Promise<DisposalTripView> {
    const trip = await this.findTrip(organizationId, tripId);
    if (trip.status !== 'EN_PLANTA') {
      throw new ConflictException(
        'Solo se puede confirmar la descarga de un viaje en planta.',
      );
    }
    const memberId = await this.disposalTrips.findMemberId(
      organizationId,
      actorUserId,
    );
    const updated = await this.confirmUnload({
      trip,
      source: 'BASCULA',
      driverId: null,
      memberId,
      actorUserId,
      lat: null,
      lng: null,
    });
    const [view] = await this.toViews(organizationId, [updated]);
    return view;
  }

  async confirmUnload(input: {
    trip: DisposalTrip;
    source: DisposalUnloadSource;
    driverId: string | null;
    memberId: string | null;
    actorUserId: string;
    lat: number | null;
    lng: number | null;
    unloadedAt?: Date;
  }): Promise<DisposalTrip> {
    const { trip } = input;
    if (trip.unloadedAt) {
      throw new ConflictException(DISPOSAL_UNLOAD_ALREADY_CONFIRMED_MESSAGE);
    }
    const unloadedAt = input.unloadedAt ?? new Date();
    const finalize = trip.netWeightMethod === 'ENTRADA_TARA';
    const updated = await this.disposalTrips.confirmUnload({
      tripId: trip.id,
      organizationId: trip.organizationId,
      unloadedAt,
      source: input.source,
      driverId: input.driverId,
      memberId: input.memberId,
      lat: input.lat,
      lng: input.lng,
      finalize,
    });
    if (!updated) {
      throw new ConflictException(DISPOSAL_UNLOAD_ALREADY_CONFIRMED_MESSAGE);
    }
    await this.auditLogService.record({
      action: 'disposalTrip.unloadConfirmed',
      entityType: 'DisposalTrip',
      entityId: trip.id,
      organizationId: trip.organizationId,
      actorUserId: input.actorUserId,
      requestId: null,
      ipAddress: null,
      userAgent: null,
      metadata: {
        body: {
          plate: trip.plate,
          source: input.source,
          unloadedAt: unloadedAt.toISOString(),
          ...(input.lat !== null && input.lng !== null
            ? { lat: input.lat, lng: input.lng }
            : {}),
        },
      },
    });
    if (finalize) {
      await this.auditLogService.record({
        action: 'disposalTrip.finalizedByUnload',
        entityType: 'DisposalTrip',
        entityId: trip.id,
        organizationId: trip.organizationId,
        actorUserId: input.actorUserId,
        requestId: null,
        ipAddress: null,
        userAgent: null,
        metadata: {
          body: {
            plate: trip.plate,
            entryWeight: trip.entryWeight,
            tareWeight: trip.tareWeight,
            netWeight: trip.netWeight,
            netWeightMethod: trip.netWeightMethod,
          },
        },
      });
      await this.notifyServicesCompleted(updated, 'DESCARGA_SIN_PESAJE_SALIDA');
      await this.ensureOpenTripSafely(trip.organizationId, trip.vehicleId);
    }
    return updated;
  }

  findTripById(
    organizationId: string,
    tripId: string,
  ): Promise<DisposalTrip | null> {
    return this.disposalTrips.findById(organizationId, tripId);
  }

  private async findTrip(
    organizationId: string,
    tripId: string,
  ): Promise<DisposalTrip> {
    const trip = await this.disposalTrips.findById(organizationId, tripId);
    if (!trip) throw new NotFoundException('Viaje no encontrado.');
    return trip;
  }

  private async checkVehicleMaxLoad(
    organizationId: string,
    vehicleId: string,
    netWeight: number | null,
    confirmed: boolean,
  ): Promise<boolean> {
    if (netWeight === null || !this.vehicles) return false;
    let axle: {
      pesoMaximoKg: number | null;
      toleranciaPositivaPct: number | null;
    } | null;
    try {
      const vehicle = await this.vehicles.findOne(vehicleId, organizationId);
      axle = vehicle.axleConfiguration;
    } catch (error) {
      if (error instanceof NotFoundException) return false;
      throw error;
    }
    const maxLoad = vehicleMaxLoadKg(
      axle?.pesoMaximoKg ?? null,
      axle?.toleranciaPositivaPct ?? null,
    );
    if (maxLoad === null || !exceedsVehicleMaxLoad(netWeight, maxLoad)) {
      return false;
    }
    if (!confirmed) {
      throw new UnprocessableEntityException(
        disposalOverCapacityMessage(netWeight, maxLoad),
      );
    }
    return true;
  }

  private async resolveScale(
    organizationId: string,
    scaleId: string,
    weight: number,
  ): Promise<WeighingScaleRecord> {
    if (!Number.isFinite(weight) || weight <= 0) {
      throw new BadRequestException('El peso debe ser mayor a cero.');
    }
    const scale = await this.disposalTrips.findScale(organizationId, scaleId);
    if (!scale || !scale.active) {
      throw new BadRequestException('La báscula no existe o está inactiva.');
    }
    if (scale.maxCapacity !== null && weight > scale.maxCapacity) {
      throw new BadRequestException(
        `El peso supera la capacidad máxima de la báscula (${scale.maxCapacity} kg).`,
      );
    }
    return scale;
  }

  private async tripServices(
    organizationId: string,
    trip: DisposalTrip,
  ): Promise<ScheduledService[]> {
    if (trip.status === 'PENDIENTE_INGRESO') {
      const services = await this.scheduledServices.findByVehicleForTrip(
        organizationId,
        trip.vehicleId,
        trip.serviceDate,
      );
      return services.filter(
        (service) => service.status === 'PENDIENTE_INGRESO',
      );
    }
    const enteredIds = distinct(
      trip.entries.map((entry) => entry.scheduledServiceId),
    );
    if (enteredIds.length === 0) return [];
    const services = await this.scheduledServices.findByIds(
      organizationId,
      enteredIds,
    );
    const order = new Map(enteredIds.map((id, index) => [id, index]));
    return services.sort(
      (a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0),
    );
  }

  private async resolveEntries(
    organizationId: string,
    services: ScheduledService[],
    inputs: RegisterEntry['entries'],
  ): Promise<ResolvedEntry[]> {
    const serviceById = new Map(
      services.map((service) => [service.id, service]),
    );
    const wasteTypeIds = distinct(inputs.map((entry) => entry.wasteTypeId));
    const lookupClientIds = distinct(
      inputs.map(
        (entry) =>
          serviceById.get(entry.scheduledServiceId)?.clientId ?? entry.clientId,
      ),
    );
    const [treatments, clients, wasteTypeNames] = await Promise.all([
      this.treatmentCatalog.findTreatmentsByWasteTypes(
        organizationId,
        wasteTypeIds,
      ),
      lookupClientIds.length > 0
        ? this.clientDirectory.findOrganizationClients(
            organizationId,
            lookupClientIds,
          )
        : Promise.resolve({} as Record<string, DirectoryClient>),
      this.disposalTrips.findParameterNames(organizationId, wasteTypeIds),
    ]);

    const resolved = inputs.map((entry) => {
      const service = serviceById.get(entry.scheduledServiceId)!;
      const allowed: CatalogTreatment[] = treatments[entry.wasteTypeId] ?? [];
      const treatment = allowed.find((item) => item.id === entry.treatmentId);
      if (!treatment) {
        throw new BadRequestException(
          `El tratamiento seleccionado no aplica para el residuo ${wasteTypeNames[entry.wasteTypeId] ?? entry.wasteTypeId} del servicio ${serviceReference(service)}.`,
        );
      }
      if (!treatment.disposalSite) {
        throw new BadRequestException(
          `El tratamiento ${treatment.name} no tiene celda de disposición configurada para el residuo ${wasteTypeNames[entry.wasteTypeId] ?? entry.wasteTypeId}. Configúrala en Tratamientos.`,
        );
      }
      const requestedClientId = entry.clientId ?? null;
      if (
        service.clientId &&
        requestedClientId &&
        requestedClientId !== service.clientId
      ) {
        throw new BadRequestException(
          `El cliente indicado no corresponde al servicio ${serviceReference(service)}.`,
        );
      }
      if (
        !service.clientId &&
        requestedClientId &&
        !clients[requestedClientId]
      ) {
        throw new BadRequestException(
          `El cliente indicado para el servicio ${serviceReference(service)} no es válido.`,
        );
      }
      const clientId = service.clientId ?? requestedClientId;
      return {
        scheduledServiceId: service.id,
        clientId,
        generatorId: entry.generatorId,
        generatorName: '',
        generatorDocument: null,
        wasteTypeId: entry.wasteTypeId,
        originId: null,
        originAddress: (clientId ? clients[clientId]?.address : null) ?? null,
        treatmentId: entry.treatmentId,
        disposalSiteId: treatment.disposalSite.id,
        manifestNumber:
          entry.manifestNumber?.trim() ||
          service.result?.manifestNumber?.trim() ||
          null,
      };
    });
    return this.withGenerators(organizationId, resolved, serviceById);
  }

  private async withGenerators(
    organizationId: string,
    entries: ResolvedEntry[],
    serviceById: Map<string, ScheduledService>,
  ): Promise<ResolvedEntry[]> {
    if (!this.clientGenerators) return entries;
    const idsByClient = new Map<string, string[]>();
    for (const entry of entries) {
      if (!entry.clientId) {
        throw new BadRequestException(
          `Selecciona el cliente del servicio ${serviceReference(serviceById.get(entry.scheduledServiceId)!)} para elegir el generador.`,
        );
      }
      const ids = idsByClient.get(entry.clientId) ?? [];
      ids.push(entry.generatorId!);
      idsByClient.set(entry.clientId, ids);
    }
    const refs = new Map<string, Map<string, GeneratorRef>>();
    for (const [clientId, ids] of idsByClient) {
      refs.set(
        clientId,
        await this.clientGenerators.assertAllowed(
          organizationId,
          clientId,
          ids,
        ),
      );
    }
    return entries.map((entry) => {
      const ref = refs.get(entry.clientId!)!.get(entry.generatorId!)!;
      return {
        ...entry,
        generatorName: ref.name,
        generatorDocument: ref.documentNumber,
      };
    });
  }

  async listClientGenerators(organizationId: string, clientId: string) {
    if (!this.clientGenerators) return [];
    return this.clientGenerators.list(organizationId, clientId);
  }

  async generatorDocumentTypes(organizationId: string) {
    if (!this.clientGenerators) return [];
    return this.clientGenerators.documentTypes(organizationId);
  }

  async addClientGenerator(
    organizationId: string,
    clientId: string,
    dto: CreateGenerator,
  ) {
    if (!this.clientGenerators) {
      throw new BadRequestException('Generadores no disponibles.');
    }
    return this.clientGenerators.add(organizationId, clientId, dto);
  }

  private async declaredKgInputs(
    organizationId: string,
    services: ScheduledService[],
  ): Promise<
    (scheduledServiceId: string, wasteTypeId: string) => DeclaredKgInput
  > {
    const unitIds = distinct([
      ...services.flatMap((service) =>
        (service.result?.discharges ?? []).map(
          (discharge) => discharge.measurementUnitId,
        ),
      ),
      ...services.flatMap((service) =>
        service.wasteTypes.map((wasteType) => wasteType.measurementUnitId),
      ),
    ]);
    const units =
      unitIds.length > 0
        ? await this.disposalTrips.findMeasurementUnits(organizationId, unitIds)
        : [];
    const unitsById = new Map(units.map((unit) => [unit.id, unit]));
    const serviceById = new Map(
      services.map((service) => [service.id, service]),
    );
    return (scheduledServiceId, wasteTypeId) => {
      const service = serviceById.get(scheduledServiceId);
      const declared = service?.wasteTypes.find(
        (wasteType) => wasteType.id === wasteTypeId,
      );
      return {
        discharges: (service?.result?.discharges ?? [])
          .filter((discharge) => discharge.wasteTypeId === wasteTypeId)
          .map((discharge) => ({
            quantity: Number(discharge.quantity),
            measurementUnitId: discharge.measurementUnitId ?? null,
          })),
        dischargeSource: service?.isClientDelivery ? 'CLIENTE' : 'CONDUCTOR',
        serviceDeclared: declared?.declaredQuantity
          ? {
              quantity: declared.declaredQuantity,
              measurementUnitId: declared.measurementUnitId ?? null,
            }
          : null,
        unitsById,
      };
    };
  }

  private async withDeclaredKg(
    organizationId: string,
    services: ScheduledService[],
    entries: ResolvedEntry[],
    inputs: RegisterEntry['entries'],
  ): Promise<{
    entries: DisposalTripEntryToCreate[];
    overrides: DeclaredKgOverride[];
  }> {
    const inputFor = await this.declaredKgInputs(organizationId, services);
    const overrides: DeclaredKgOverride[] = [];
    const missing: ResolvedEntry[] = [];
    const resolved = entries.map((entry, index) => {
      const input = inputFor(entry.scheduledServiceId, entry.wasteTypeId);
      const suggestion = suggestDeclaredKg(input);
      const declared = resolveDeclaredKg({
        ...input,
        operatorKg: inputs[index]?.declaredKg ?? null,
      });
      if (!declared) {
        missing.push(entry);
        return null;
      }
      if (declared.source === 'BASCULA') {
        overrides.push({
          scheduledServiceId: entry.scheduledServiceId,
          wasteTypeId: entry.wasteTypeId,
          suggestedKg: suggestion?.kg ?? null,
          suggestedSource: suggestion?.source ?? null,
          declaredKg: declared.kg,
        });
      }
      return {
        ...entry,
        declaredKg: declared.kg,
        declaredKgSource: declared.source,
      };
    });
    if (missing.length > 0) {
      const names = await this.disposalTrips.findParameterNames(
        organizationId,
        distinct(missing.map((entry) => entry.wasteTypeId)),
      );
      const detail = missing
        .map(
          (entry) =>
            `${names[entry.wasteTypeId] ?? entry.wasteTypeId} de ${entry.generatorName}`,
        )
        .join(', ');
      throw new BadRequestException(
        `Digita los kg declarados de: ${detail}. La cantidad registrada no se puede convertir a kg.`,
      );
    }
    return {
      entries: resolved.filter(
        (entry): entry is DisposalTripEntryToCreate => entry !== null,
      ),
      overrides,
    };
  }

  private async coverageMessage(
    organizationId: string,
    services: ScheduledService[],
    issue: CoverageIssue,
  ): Promise<string> {
    const service = services.find(
      (candidate) => candidate.id === issue.scheduledServiceId,
    );
    const reference = service ? serviceReference(service) : '';
    if (issue.kind === 'UNKNOWN_SERVICE') {
      return 'Uno de los servicios indicados no pertenece a este viaje o ya no está pendiente de ingreso.';
    }
    if (issue.kind === 'MISSING_SERVICE') {
      return `Registra al menos un residuo para el servicio ${reference}.`;
    }
    const names = await this.disposalTrips.findParameterNames(organizationId, [
      issue.wasteTypeId,
    ]);
    const wasteTypeName = names[issue.wasteTypeId] ?? issue.wasteTypeId;
    if (issue.kind === 'UNEXPECTED_WASTE_TYPE') {
      return `El residuo ${wasteTypeName} no fue registrado en la recolección del servicio ${reference}.`;
    }
    return `Falta registrar el residuo ${wasteTypeName} del servicio ${reference}.`;
  }

  private async buildDetail(
    organizationId: string,
    trip: DisposalTrip,
    vehicle: WeighingVehicleRecord,
  ): Promise<WeighingTripDetail> {
    const services = await this.tripServices(organizationId, trip);
    const discharges = services.flatMap(
      (service) => service.result?.discharges ?? [],
    );
    const wasteTypeIds = distinct(
      services.flatMap((service) => dischargedWasteTypeIds(service)),
    );
    const unitIds = distinct(discharges.map((d) => d.measurementUnitId));
    const clientIds = distinct(services.map((service) => service.clientId));
    const driverIds = distinct(services.map((service) => service.driverId));

    const [
      names,
      treatments,
      clients,
      origins,
      driverNames,
      hazardousIds,
      declaredWeight,
    ] = await Promise.all([
      this.disposalTrips.findParameterNames(organizationId, [
        ...wasteTypeIds,
        ...unitIds,
      ]),
      wasteTypeIds.length > 0
        ? this.treatmentCatalog.findTreatmentsByWasteTypes(
            organizationId,
            wasteTypeIds,
          )
        : Promise.resolve({} as Record<string, CatalogTreatment[]>),
      clientIds.length > 0
        ? this.clientDirectory.findOrganizationClients(
            organizationId,
            clientIds,
          )
        : Promise.resolve({} as Record<string, DirectoryClient>),
      this.disposalTrips.findOrigins(organizationId),
      this.disposalTrips.findDriverNames(organizationId, driverIds),
      this.disposalTrips.findHazardousWasteTypeIds(
        organizationId,
        wasteTypeIds,
      ),
      this.declaredWeightOf(organizationId, services),
    ]);
    const requestGenerators = this.clientGenerators
      ? await this.clientGenerators.requestGeneratorIds(
          services.flatMap((service) =>
            service.externalRequestId ? [service.externalRequestId] : [],
          ),
        )
      : new Map<string, string[]>();
    const declaredInputFor = await this.declaredKgInputs(
      organizationId,
      services,
    );
    const hazardousSet = new Set(hazardousIds);
    const allowedByService = new Map(
      await Promise.all(
        services.map(
          async (service) =>
            [
              service.id,
              service.clientId
                ? await this.findClientWasteTypeOptions(
                    organizationId,
                    service.clientId,
                    service.serviceDate.toISOString().slice(0, 10),
                    plannedWasteTypeIdsOf(service),
                  )
                : null,
            ] as const,
        ),
      ),
    );

    const tripServices: WeighingTripService[] = services.map((service) => {
      const client = service.clientId ? clients[service.clientId] : undefined;
      return {
        id: service.id,
        serviceNumber: service.serviceNumber,
        label: service.label,
        status: service.status,
        pickupTime: service.pickupTime,
        completedAt: service.completedAt
          ? service.completedAt.toISOString()
          : null,
        driverId: service.driverId,
        driverName:
          (service.driverId ? driverNames[service.driverId] : undefined) ??
          service.driverName ??
          null,
        clientId: service.clientId,
        clientName: client?.name ?? null,
        clientDocumentNumber: client?.documentNumber ?? null,
        clientAddress: client?.address ?? null,
        requestGeneratorIds: service.externalRequestId
          ? (requestGenerators.get(service.externalRequestId) ?? [])
          : [],
        manifestNumber: service.result?.manifestNumber ?? null,
        discharges: (service.result?.discharges ?? []).map((discharge) => ({
          wasteTypeId: discharge.wasteTypeId,
          wasteTypeName: names[discharge.wasteTypeId] ?? null,
          hazardous: hazardousSet.has(discharge.wasteTypeId),
          quantity: discharge.quantity,
          measurementUnitId: discharge.measurementUnitId,
          measurementUnitName: discharge.measurementUnitId
            ? (names[discharge.measurementUnitId] ?? null)
            : null,
          suggestedTreatments: treatments[discharge.wasteTypeId] ?? [],
        })),
        allowedWasteTypes: allowedByService.get(service.id) ?? null,
        outsideWindow: service.outsideWindow ?? false,
        declaredKgSuggestions: distinct([
          ...dischargedWasteTypeIds(service),
          ...service.wasteTypes.map((wasteType) => wasteType.id),
        ]).flatMap((wasteTypeId): WeighingDeclaredKgSuggestion[] => {
          const suggestion = suggestDeclaredKg(
            declaredInputFor(service.id, wasteTypeId),
          );
          return suggestion ? [{ wasteTypeId, ...suggestion }] : [];
        }),
      };
    });

    return {
      trip: (await this.toViews(organizationId, [trip]))[0],
      vehicle: toWeighingVehicle(vehicle),
      services: tripServices,
      origins,
      declaredWeight,
    };
  }

  private async declaredWeightOf(
    organizationId: string,
    services: ScheduledService[],
  ): Promise<KgTotal> {
    const discharges = services.flatMap(
      (service) => service.result?.discharges ?? [],
    );
    const units = await this.disposalTrips.findMeasurementUnits(
      organizationId,
      distinct(discharges.map((discharge) => discharge.measurementUnitId)),
    );
    return sumToKg(
      discharges.map((discharge) => ({
        quantity: Number(discharge.quantity),
        measurementUnitId: discharge.measurementUnitId ?? null,
      })),
      new Map(units.map((unit) => [unit.id, unit])),
    );
  }
}
