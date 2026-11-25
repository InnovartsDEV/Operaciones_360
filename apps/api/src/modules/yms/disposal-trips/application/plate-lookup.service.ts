import {
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import {
  normalizePlate,
  parkEntryTypeOf,
  tripRequiresUnloadConfirmation,
  type PlateClientDelivery,
  type PlateClientOwner,
  type PlateDeliveryWindow,
  type PlateHistoryItem,
  type PlateLastWeighing,
  type PlateLookupOpenTrip,
  type PlateLookupResult,
  type PlateLookupVehicle,
  type PlatePendingService,
  type PlateUpcomingService,
  type ScheduledServiceStatus,
} from '@repo/shared';
import {
  CLIENT_DIRECTORY_PORT,
  type ClientDirectoryPort,
  type DirectoryClient,
} from '../../../tms/domain/ports/client-directory.port';
import {
  VEHICLE_CAPACITY_PORT,
  type VehicleCapacityPort,
} from '../../../tms/domain/ports/vehicle-capacity.port';
import {
  SCHEDULED_SERVICE_REPOSITORY,
  type ScheduledServiceRepositoryPort,
} from '../../../tms/fixed-routes/domain/ports/scheduled-service.repository.port';
import type { ScheduledService } from '../../../tms/fixed-routes/domain/entities/scheduled-service.entity';
import { bogotaToday } from '../../../tms/driver-portal/domain/driver-kpis';
import { RouteScheduleService } from '../../../tms/fixed-routes/application/route-schedule.service';
import { VehiclesService } from '../../../tms/vehicles/application/vehicles.service';
import type { DisposalTrip } from '../domain/entities/disposal-trip.entity';
import {
  DISPOSAL_TRIP_REPOSITORY,
  type DisposalTripRepositoryPort,
} from '../domain/ports/disposal-trip.repository.port';
import { DisposalTripsService } from './disposal-trips.service';
import {
  DeliveryWindowsService,
  deliveryWindowOutsideReason,
} from '../../../tms/scheduled-services/application/delivery-windows.service';
import {
  DELIVERY_WINDOW_PROGRESS_PORT,
  type DeliveryWindowProgressPort,
} from '../../../tms/domain/ports/delivery-window-progress.port';

const HISTORY_SIZE = 10;
const UPCOMING_STATUSES: ScheduledServiceStatus[] = [
  'PROGRAMADO',
  'CONFIRMADO',
  'EN_RUTA',
  'RECOLECTANDO',
];

function toIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function distinct(values: (string | null | undefined)[]): string[] {
  return [...new Set(values.filter((value): value is string => !!value))];
}

@Injectable()
export class PlateLookupService {
  constructor(
    @Inject(DISPOSAL_TRIP_REPOSITORY)
    private readonly disposalTrips: DisposalTripRepositoryPort,
    @Inject(SCHEDULED_SERVICE_REPOSITORY)
    private readonly scheduledServices: ScheduledServiceRepositoryPort,
    @Inject(CLIENT_DIRECTORY_PORT)
    private readonly clientDirectory: ClientDirectoryPort,
    @Inject(VEHICLE_CAPACITY_PORT)
    private readonly vehicleCapacity: VehicleCapacityPort,
    private readonly vehicles: VehiclesService,
    private readonly disposalTripsService: DisposalTripsService,
    private readonly routeSchedule: RouteScheduleService,
    private readonly deliveryWindows: DeliveryWindowsService,
    @Optional()
    @Inject(DELIVERY_WINDOW_PROGRESS_PORT)
    private readonly windowProgress?: DeliveryWindowProgressPort,
  ) {}

  async lookup(
    organizationId: string,
    rawPlate: string,
  ): Promise<PlateLookupResult> {
    const plate = normalizePlate(rawPlate);
    const record = plate
      ? await this.disposalTrips.findVehicleByPlate(organizationId, plate)
      : null;
    if (!record) {
      throw new NotFoundException(
        `La placa ${plate || rawPlate.trim().toUpperCase()} no está registrada en la flota.`,
      );
    }

    const today = bogotaToday(new Date());
    const [
      vehicleEntity,
      driverIds,
      openTrip,
      lastFinalized,
      recent,
      todayServices,
    ] = await Promise.all([
      this.vehicles.findOne(record.id, organizationId),
      this.disposalTrips.findAssignedDriverIds(organizationId, record.id),
      this.disposalTrips.findOpenTripByVehicle(organizationId, record.id),
      this.disposalTrips.findLastFinalizedTrip(organizationId, record.id),
      this.disposalTrips.findRecentTripsByVehicle(
        organizationId,
        record.id,
        HISTORY_SIZE,
      ),
      this.scheduledServices.findByVehicleAndDate(
        organizationId,
        record.id,
        today,
      ),
    ]);

    const [capacity, parameterNames, driverNames, openTripDrivers] =
      await Promise.all([
        this.vehicleCapacity.getMaxCapacity(vehicleEntity),
        record.vehicleTypeId
          ? this.disposalTrips.findParameterNames(organizationId, [
              record.vehicleTypeId,
            ])
          : Promise.resolve({} as Record<string, string>),
        driverIds.length > 0
          ? this.disposalTrips.findDriverNames(organizationId, driverIds)
          : Promise.resolve({} as Record<string, string>),
        openTrip?.driverId
          ? this.disposalTrips.findDriverNames(organizationId, [
              openTrip.driverId,
            ])
          : Promise.resolve({} as Record<string, string>),
      ]);

    const vehicle: PlateLookupVehicle = {
      id: record.id,
      plate: record.plate,
      name: record.name,
      vehicleTypeName: record.vehicleTypeId
        ? (parameterNames[record.vehicleTypeId] ?? null)
        : null,
      capacity: capacity
        ? { value: capacity.value, unit: capacity.unit }
        : null,
      requiresExitWeighing: record.requiresExitWeighing,
      tareWeight: record.tareWeight,
      isActive: record.isActive,
      assignedDrivers: Object.values(driverNames),
    };

    const [pendingServices, upcomingServices, history] = await Promise.all([
      this.pendingServices(organizationId, openTrip),
      this.upcomingServices(organizationId, todayServices),
      this.historyOf(organizationId, recent),
    ]);

    const { clientOwner, clientDeliveries, deliveryWindow } =
      await this.clientFleetOf(
        organizationId,
        vehicleEntity.clientId,
        record.id,
        today,
      );

    return {
      vehicle,
      openTrip: openTrip
        ? this.toOpenTrip(
            openTrip,
            openTrip.driverId
              ? (openTripDrivers[openTrip.driverId] ?? null)
              : null,
          )
        : null,
      pendingServices,
      upcomingServices,
      clientOwner,
      clientDeliveries,
      deliveryWindow,
      lastWeighing: lastFinalized ? this.toLastWeighing(lastFinalized) : null,
      history,
    };
  }

  private async clientFleetOf(
    organizationId: string,
    clientId: string | null,
    vehicleId: string,
    today: Date,
  ): Promise<{
    clientOwner: PlateClientOwner | null;
    clientDeliveries: PlateClientDelivery[];
    deliveryWindow: PlateDeliveryWindow | null;
  }> {
    if (!clientId) {
      return { clientOwner: null, clientDeliveries: [], deliveryWindow: null };
    }
    await this.routeSchedule.materializeForDate(organizationId, today);
    const [owners, due, deliveryWindow] = await Promise.all([
      this.clientDirectory.findOrganizationClients(organizationId, [clientId]),
      this.scheduledServices.findClientDeliveriesDue(
        organizationId,
        vehicleId,
        today,
      ),
      this.deliveryWindowOf(organizationId, vehicleId, toIsoDate(today)),
    ]);
    const todayKey = toIsoDate(today);
    return {
      deliveryWindow,
      clientOwner: { id: clientId, name: owners[clientId]?.name ?? 'Cliente' },
      clientDeliveries: due.map((service) => {
        const serviceDate = toIsoDate(service.serviceDate);
        return {
          id: service.id,
          serviceNumber: service.serviceNumber,
          label: service.label,
          serviceDate,
          pickupTime: service.pickupTime,
          status: service.status,
          overdue: serviceDate < todayKey,
        };
      }),
    };
  }

  private async deliveryWindowOf(
    organizationId: string,
    vehicleId: string,
    today: string,
  ): Promise<PlateDeliveryWindow | null> {
    const window = await this.deliveryWindows.findVigenteForVehicle(
      organizationId,
      vehicleId,
      today,
    );
    if (!window) return null;
    const [entriesCount, progress] = await Promise.all([
      this.deliveryWindows.countEntries(window.id),
      this.windowProgress
        ? this.windowProgress.findProgress(
            organizationId,
            window.externalRequestId,
          )
        : Promise.resolve(null),
    ]);
    return {
      id: window.id,
      externalRequestId: window.externalRequestId,
      requestFolio: window.label,
      startDate: toIsoDate(window.startDate),
      endDate: toIsoDate(window.endDate),
      startTime: window.startTime,
      endTime: window.endTime,
      entriesCount,
      requestedKg: progress?.requestedKg ?? null,
      deliveredKg: progress?.deliveredKg ?? 0,
      outsideReason: deliveryWindowOutsideReason(window, new Date()),
    };
  }

  private toOpenTrip(
    trip: DisposalTrip,
    driverName: string | null,
  ): PlateLookupOpenTrip {
    return {
      id: trip.id,
      tripNumber: trip.tripNumber,
      status: trip.status,
      ticketNumber: trip.ticketNumber,
      serviceDate: toIsoDate(trip.serviceDate),
      driverName,
      unloadedAt: trip.unloadedAt ? trip.unloadedAt.toISOString() : null,
      unloadedSource: trip.unloadedSource,
      unloadConfirmationRequired: tripRequiresUnloadConfirmation(
        trip.entries.map(
          (entry) => entry.disposalSiteRequiresUnloadConfirmation,
        ),
      ),
      netWeightMethod: trip.netWeightMethod,
    };
  }

  private toLastWeighing(trip: DisposalTrip): PlateLastWeighing {
    return {
      tripId: trip.id,
      serviceDate: toIsoDate(trip.serviceDate),
      tripNumber: trip.tripNumber,
      ticketNumber: trip.ticketNumber,
      tare: trip.exitWeight ?? trip.tareWeight,
      entryWeight: trip.entryWeight,
      netWeight: trip.netWeight,
      netWeightMethod: trip.netWeightMethod,
      exitAt: trip.exitAt ? trip.exitAt.toISOString() : null,
    };
  }

  private async pendingServices(
    organizationId: string,
    openTrip: DisposalTrip | null,
  ): Promise<PlatePendingService[]> {
    if (!openTrip || openTrip.status !== 'PENDIENTE_INGRESO') return [];
    const detail = await this.disposalTripsService.getDetail(
      organizationId,
      openTrip.id,
    );
    const tripServices =
      detail.services.length > 0
        ? await this.scheduledServices.findByIds(
            organizationId,
            detail.services.map((service) => service.id),
          )
        : [];
    const typeById = new Map(
      tripServices.map((service) => [service.id, parkEntryTypeOf(service)]),
    );
    return detail.services.map((service) => ({
      ...service,
      parkEntryType: typeById.get(service.id) ?? 'PUNTUAL',
    }));
  }

  private async upcomingServices(
    organizationId: string,
    todayServices: ScheduledService[],
  ): Promise<PlateUpcomingService[]> {
    const upcoming = todayServices.filter((service) =>
      UPCOMING_STATUSES.includes(service.status),
    );
    const clientIds = distinct(upcoming.map((service) => service.clientId));
    const clients =
      clientIds.length > 0
        ? await this.clientDirectory.findOrganizationClients(
            organizationId,
            clientIds,
          )
        : ({} as Record<string, DirectoryClient>);
    return upcoming.map((service) => ({
      id: service.id,
      serviceNumber: service.serviceNumber,
      label: service.label,
      pickupTime: service.pickupTime,
      status: service.status,
      clientName: service.clientId
        ? (clients[service.clientId]?.name ?? null)
        : null,
    }));
  }

  private async historyOf(
    organizationId: string,
    trips: DisposalTrip[],
  ): Promise<PlateHistoryItem[]> {
    if (trips.length === 0) return [];
    const [views, wasteNames] = await Promise.all([
      this.disposalTripsService.toViews(organizationId, trips),
      this.disposalTrips.findParameterNames(
        organizationId,
        distinct(
          trips.flatMap((trip) => trip.entries.map((e) => e.wasteTypeId)),
        ),
      ),
    ]);
    return views.map((view) => ({
      id: view.id,
      serviceDate: view.serviceDate,
      tripNumber: view.tripNumber,
      ticketNumber: view.ticketNumber,
      status: view.status,
      entryWeight: view.entryWeight,
      exitWeight: view.exitWeight,
      netWeight: view.netWeight,
      tareWeight: view.tareWeight,
      netWeightMethod: view.netWeightMethod,
      exitAt: view.exitAt,
      parkEntryTypes: view.parkEntryTypes,
      entries: view.entries.map((entry) => ({
        clientName: entry.clientName,
        generatorName: entry.generatorName,
        wasteTypeName: wasteNames[entry.wasteTypeId] ?? null,
        manifestNumber: entry.manifestNumber,
      })),
    }));
  }
}
