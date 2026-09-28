import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  normalizePlate,
  type DisposalTrip as DisposalTripView,
  type DisposalTripListQuery,
  type RegisterEntry,
  type RegisterExit,
  type WeighingPlateLookup,
  type WeighingTripDetail,
  type WeighingTripService,
  type WeighingVehicle,
} from '@repo/shared';
import { AuditLogService } from '../../../audit/application/audit-log.service';
import {
  CLIENT_DIRECTORY_PORT,
  type ClientDirectoryPort,
  type DirectoryClient,
} from '../../domain/ports/client-directory.port';
import {
  WASTE_TREATMENT_CATALOG_PORT,
  type CatalogTreatment,
  type WasteTreatmentCatalogPort,
} from '../../domain/ports/waste-treatment-catalog.port';
import {
  SCHEDULED_SERVICE_REPOSITORY,
  type ScheduledServiceRepositoryPort,
} from '../../fixed-routes/domain/ports/scheduled-service.repository.port';
import type { ScheduledService } from '../../fixed-routes/domain/entities/scheduled-service.entity';
import { parseServiceDate } from '../../fixed-routes/domain/parse-service-date';
import { bogotaToday } from '../../driver-portal/domain/driver-kpis';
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

function toIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function distinct(values: (string | null | undefined)[]): string[] {
  return [...new Set(values.filter((value): value is string => !!value))];
}

function toWeighingVehicle(vehicle: WeighingVehicleRecord): WeighingVehicle {
  return { id: vehicle.id, plate: vehicle.plate, name: vehicle.name };
}

function serviceReference(service: ScheduledService): string {
  return service.serviceNumber ?? service.label ?? service.id;
}

export function toDisposalTripView(
  trip: DisposalTrip,
  clientNames: Record<string, string> = {},
): DisposalTripView {
  return {
    id: trip.id,
    organizationId: trip.organizationId,
    vehicleId: trip.vehicleId,
    plate: trip.plate,
    driverId: trip.driverId,
    disposalSiteId: trip.disposalSiteId,
    serviceDate: toIsoDate(trip.serviceDate),
    tripNumber: trip.tripNumber,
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
    observations: trip.observations,
    createdAt: trip.createdAt.toISOString(),
    updatedAt: trip.updatedAt.toISOString(),
    entries: trip.entries.map((entry) => ({
      id: entry.id,
      tripId: entry.tripId,
      scheduledServiceId: entry.scheduledServiceId,
      clientId: entry.clientId,
      clientName: entry.clientId ? (clientNames[entry.clientId] ?? null) : null,
      generatorName: entry.generatorName,
      generatorDocument: entry.generatorDocument,
      wasteTypeId: entry.wasteTypeId,
      originId: entry.originId,
      treatmentId: entry.treatmentId,
      createdAt: entry.createdAt.toISOString(),
    })),
  };
}

@Injectable()
export class DisposalTripsService {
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
  ) {}

  async list(
    organizationId: string,
    query: DisposalTripListQuery,
  ): Promise<DisposalTripView[]> {
    const trips = await this.disposalTrips.findMany({
      organizationId,
      serviceDate: query.date
        ? parseServiceDate(query.date)
        : bogotaToday(new Date()),
      includeOpen: !query.date,
      status: query.status,
      plate: query.plate,
    });
    return this.toViews(organizationId, trips);
  }

  private async toViews(
    organizationId: string,
    trips: DisposalTrip[],
  ): Promise<DisposalTripView[]> {
    const clientIds = distinct(
      trips.flatMap((trip) => trip.entries.map((entry) => entry.clientId)),
    );
    const clients =
      clientIds.length > 0
        ? await this.clientDirectory.findOrganizationClients(
            organizationId,
            clientIds,
          )
        : ({} as Record<string, DirectoryClient>);
    const names = Object.fromEntries(
      Object.values(clients).map((client) => [client.id, client.name]),
    );
    return trips.map((trip) => toDisposalTripView(trip, names));
  }

  async lookupByPlate(
    organizationId: string,
    rawPlate: string,
    vehicleId?: string,
  ): Promise<WeighingPlateLookup> {
    const plate = normalizePlate(rawPlate ?? '');
    if (!plate) {
      throw new BadRequestException('Ingresa la placa del vehículo.');
    }
    const today = bogotaToday(new Date());
    const vehicles = await this.disposalTrips.findVehiclesByPlate(
      organizationId,
      plate,
    );
    if (vehicles.length === 0) {
      throw new NotFoundException(
        `No hay un vehículo registrado con la placa ${plate}.`,
      );
    }

    let vehicle: WeighingVehicleRecord | undefined;
    if (vehicleId) {
      vehicle = vehicles.find((candidate) => candidate.id === vehicleId);
      if (!vehicle) {
        throw new NotFoundException(
          `El vehículo seleccionado no tiene la placa ${plate}.`,
        );
      }
    } else if (vehicles.length === 1) {
      vehicle = vehicles[0];
    } else {
      const withWork = new Set(
        await this.disposalTrips.findVehicleIdsWithPendingWork(
          organizationId,
          vehicles.map((candidate) => candidate.id),
          today,
        ),
      );
      const candidates = vehicles.filter((candidate) =>
        withWork.has(candidate.id),
      );
      if (candidates.length !== 1) {
        return {
          kind: 'MULTIPLE_VEHICLES',
          vehicles: (candidates.length > 0 ? candidates : vehicles).map(
            toWeighingVehicle,
          ),
        };
      }
      vehicle = candidates[0];
    }

    const pendingToday = (
      await this.scheduledServices.findByVehicleAndDate(
        organizationId,
        vehicle.id,
        today,
      )
    ).filter((service) => service.status === 'PENDIENTE_INGRESO');
    const driverIds = distinct(pendingToday.map((service) => service.driverId));

    const trip = await this.disposalTrips.takeOpenTrip({
      organizationId,
      vehicleId: vehicle.id,
      plate,
      serviceDate: today,
      driverId: driverIds.length === 1 ? driverIds[0] : null,
    });
    if (!trip) {
      throw new NotFoundException(
        `El vehículo ${plate} no tiene servicios pendientes de ingreso hoy.`,
      );
    }

    return {
      kind: 'TRIP',
      detail: await this.buildDetail(organizationId, trip, vehicle),
    };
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
    const scale = await this.resolveScale(
      organizationId,
      input.scaleId,
      input.weight,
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
    const memberId = await this.disposalTrips.findMemberId(
      organizationId,
      actorUserId,
    );
    const serviceIds = services.map((service) => service.id);

    let updated: DisposalTrip;
    try {
      updated = await this.disposalTrips.registerEntry({
        tripId: trip.id,
        organizationId,
        serviceIds,
        scaleId: scale.id,
        disposalSiteId: scale.disposalSiteId,
        weight: input.weight,
        entryAt: new Date(),
        memberId,
        observations: input.observations ?? null,
        entries,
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
          disposalSiteId: scale.disposalSiteId,
          entryWeight: input.weight,
          serviceIds,
          entries: entries.length,
        },
      },
    });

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
    if (trip.status !== 'EN_PLANTA' || trip.entryWeight === null) {
      throw new ConflictException(
        'Solo se puede registrar la salida de un viaje que está en planta.',
      );
    }
    const scale = await this.resolveScale(
      organizationId,
      input.scaleId,
      input.weight,
    );
    if (trip.disposalSiteId && scale.disposalSiteId !== trip.disposalSiteId) {
      throw new BadRequestException(
        'La báscula de salida debe pertenecer al mismo sitio de disposición del ingreso.',
      );
    }
    const netWeight = computeNetWeight(trip.entryWeight, input.weight);
    if (netWeight < 0) {
      throw new BadRequestException(
        'El peso de salida no puede ser mayor al peso de ingreso.',
      );
    }
    const memberId = await this.disposalTrips.findMemberId(
      organizationId,
      actorUserId,
    );

    let updated: DisposalTrip;
    try {
      updated = await this.disposalTrips.registerExit({
        tripId: trip.id,
        organizationId,
        scaleId: scale.id,
        weight: input.weight,
        netWeight,
        exitAt: new Date(),
        memberId,
        observations: input.observations ?? null,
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
        },
      },
    });

    const [view] = await this.toViews(organizationId, [updated]);
    return view;
  }

  private async findTrip(
    organizationId: string,
    tripId: string,
  ): Promise<DisposalTrip> {
    const trip = await this.disposalTrips.findById(organizationId, tripId);
    if (!trip) throw new NotFoundException('Viaje no encontrado.');
    return trip;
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
    const services = await this.scheduledServices.findByVehicleAndDate(
      organizationId,
      trip.vehicleId,
      trip.serviceDate,
    );
    if (trip.status === 'PENDIENTE_INGRESO') {
      return services.filter(
        (service) => service.status === 'PENDIENTE_INGRESO',
      );
    }
    const enteredIds = new Set(
      trip.entries.map((entry) => entry.scheduledServiceId),
    );
    return services.filter((service) => enteredIds.has(service.id));
  }

  private async resolveEntries(
    organizationId: string,
    services: ScheduledService[],
    inputs: RegisterEntry['entries'],
  ): Promise<DisposalTripEntryToCreate[]> {
    const serviceById = new Map(
      services.map((service) => [service.id, service]),
    );
    const wasteTypeIds = distinct(inputs.map((entry) => entry.wasteTypeId));
    const requestedClientIds = distinct(
      inputs
        .filter((entry) => !serviceById.get(entry.scheduledServiceId)?.clientId)
        .map((entry) => entry.clientId),
    );
    const [treatments, origins, clients, wasteTypeNames] = await Promise.all([
      this.treatmentCatalog.findTreatmentsByWasteTypes(
        organizationId,
        wasteTypeIds,
      ),
      this.disposalTrips.findOrigins(organizationId),
      requestedClientIds.length > 0
        ? this.clientDirectory.findOrganizationClients(
            organizationId,
            requestedClientIds,
          )
        : Promise.resolve({} as Record<string, DirectoryClient>),
      this.disposalTrips.findParameterNames(organizationId, wasteTypeIds),
    ]);
    const originIds = new Set(origins.map((origin) => origin.id));

    return inputs.map((entry) => {
      const service = serviceById.get(entry.scheduledServiceId)!;
      const allowed: CatalogTreatment[] = treatments[entry.wasteTypeId] ?? [];
      if (!allowed.some((treatment) => treatment.id === entry.treatmentId)) {
        throw new BadRequestException(
          `El tratamiento seleccionado no aplica para el residuo ${wasteTypeNames[entry.wasteTypeId] ?? entry.wasteTypeId} del servicio ${serviceReference(service)}.`,
        );
      }
      if (!originIds.has(entry.originId)) {
        throw new BadRequestException(
          `Selecciona un origen válido para el servicio ${serviceReference(service)}.`,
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
      return {
        scheduledServiceId: service.id,
        clientId: service.clientId ?? requestedClientId,
        generatorName: entry.generatorName.trim(),
        generatorDocument: entry.generatorDocument?.trim() || null,
        wasteTypeId: entry.wasteTypeId,
        originId: entry.originId,
        treatmentId: entry.treatmentId,
      };
    });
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

    const [names, treatments, clients, origins, driverNames] =
      await Promise.all([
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
      ]);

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
        manifestNumber: service.result?.manifestNumber ?? null,
        discharges: (service.result?.discharges ?? []).map((discharge) => ({
          wasteTypeId: discharge.wasteTypeId,
          wasteTypeName: names[discharge.wasteTypeId] ?? null,
          quantity: discharge.quantity,
          measurementUnitId: discharge.measurementUnitId,
          measurementUnitName: discharge.measurementUnitId
            ? (names[discharge.measurementUnitId] ?? null)
            : null,
          suggestedTreatments: treatments[discharge.wasteTypeId] ?? [],
        })),
      };
    });

    return {
      trip: (await this.toViews(organizationId, [trip]))[0],
      vehicle: toWeighingVehicle(vehicle),
      services: tripServices,
      origins,
    };
  }
}
