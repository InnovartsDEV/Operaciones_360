import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  DEFAULT_TICKET_SETTINGS,
  NET_WEIGHT_METHOD_LABEL,
  PARK_ENTRY_TYPE_LABEL,
  formatSequenceCode,
  parkEntryTypeOf,
  parseBranding,
  resolveTicketHeader,
  sortParkEntryTypes,
  type CodeNameRef,
  type DisposalTripTicketStage,
} from '@repo/shared';
import { PrismaService } from '../../../platform/prisma/prisma.service';
import { getOrganizationSettings } from '../../../../lib/organization-settings';
import { getEnabledModules } from '../../../../lib/organization-modules';
import { getWeighingTicketFormat } from '../../../../lib/ticket-number';
import {
  SCHEDULED_SERVICE_REPOSITORY,
  type ScheduledServiceRepositoryPort,
} from '../../../tms/fixed-routes/domain/ports/scheduled-service.repository.port';
import type { ScheduledService } from '../../../tms/fixed-routes/domain/entities/scheduled-service.entity';
import {
  CLIENT_DIRECTORY_PORT,
  type ClientDirectoryPort,
  type DirectoryClient,
} from '../../../tms/domain/ports/client-directory.port';
import {
  VEHICLE_CAPACITY_PORT,
  type VehicleCapacityPort,
} from '../../../tms/domain/ports/vehicle-capacity.port';
import { VehiclesService } from '../../../tms/vehicles/application/vehicles.service';
import type { Vehicle } from '../../../tms/vehicles/domain/entities/vehicle.entity';
import type { DisposalTrip } from '../domain/entities/disposal-trip.entity';
import {
  DISPOSAL_TRIP_REPOSITORY,
  DisposalTripConflictError,
  type DisposalTripRepositoryPort,
} from '../domain/ports/disposal-trip.repository.port';
import {
  TICKET_RENDERER_PORT,
  type TicketRendererPort,
} from '../domain/ports/ticket-renderer.port';
import type { TicketData } from '../domain/ticket/ticket-data';
import {
  TICKET_EMPTY_VALUE,
  TICKET_NO_DRIVER_VALUE,
  buildTicketVerificationUrl,
  formatTicketDateTime,
  formatTicketQuantity,
  formatTicketWeight,
  joinDistinct,
} from '../domain/ticket/ticket-format';
import { computeNetWeight } from '../domain/weighing-rules';

export interface GeneratedTicket {
  ticketNumber: number;
  pdf: Buffer;
}

function distinctIds(values: (string | null | undefined)[]): string[] {
  return [...new Set(values.filter((value): value is string => !!value))];
}

@Injectable()
export class DisposalTripTicketService {
  constructor(
    @Inject(DISPOSAL_TRIP_REPOSITORY)
    private readonly disposalTrips: DisposalTripRepositoryPort,
    @Inject(CLIENT_DIRECTORY_PORT)
    private readonly clientDirectory: ClientDirectoryPort,
    @Inject(VEHICLE_CAPACITY_PORT)
    private readonly vehicleCapacity: VehicleCapacityPort,
    @Inject(TICKET_RENDERER_PORT)
    private readonly renderer: TicketRendererPort,
    private readonly vehicles: VehiclesService,
    private readonly config: ConfigService,
    @Inject(SCHEDULED_SERVICE_REPOSITORY)
    private readonly scheduledServices: ScheduledServiceRepositoryPort,
    @Optional()
    private readonly prisma?: PrismaService,
  ) {}

  private async ticketConfiguration(organizationId: string) {
    if (!this.prisma) {
      return {
        header: { titleLines: [], detailLines: [] },
        logo: null,
        settings: DEFAULT_TICKET_SETTINGS,
        wasteEnabled: false,
      };
    }
    const [organization, settings, modules] = await Promise.all([
      this.prisma.organization.findUnique({
        where: { id: organizationId },
        select: { name: true, nit: true, metadata: true, logo: true },
      }),
      getOrganizationSettings(this.prisma, organizationId, 'TICKET'),
      getEnabledModules(this.prisma, organizationId),
    ]);
    const header = organization
      ? resolveTicketHeader(settings.header, organization)
      : { titleLines: [], detailLines: [] };
    const logo =
      organization?.logo ??
      parseBranding(organization?.metadata).logoUrl ??
      null;
    return {
      header,
      logo,
      settings,
      wasteEnabled: modules.has('WASTE'),
    };
  }

  async generate(
    organizationId: string,
    tripId: string,
    stage: DisposalTripTicketStage,
  ): Promise<GeneratedTicket> {
    const trip = await this.disposalTrips.findById(organizationId, tripId);
    if (!trip) throw new NotFoundException('Viaje no encontrado.');
    this.assertStage(trip, stage);
    const ticketNumber = await this.resolveTicketNumber(trip);
    const data = await this.buildData(trip, stage, ticketNumber);
    return { ticketNumber, pdf: await this.renderer.render(data) };
  }

  private assertStage(trip: DisposalTrip, stage: DisposalTripTicketStage) {
    if (stage === 'exit') {
      const usesTare = trip.netWeightMethod === 'ENTRADA_TARA';
      if (
        trip.status !== 'FINALIZADO' ||
        (!usesTare && trip.exitWeight === null)
      ) {
        throw new ConflictException(
          'El tiquete de salida solo está disponible cuando el viaje está finalizado.',
        );
      }
      return;
    }
    if (trip.status === 'PENDIENTE_INGRESO' || trip.entryWeight === null) {
      throw new ConflictException(
        'El tiquete de entrada solo está disponible cuando el ingreso ya fue registrado.',
      );
    }
  }

  private async resolveTicketNumber(trip: DisposalTrip): Promise<number> {
    if (trip.ticketNumber !== null) return trip.ticketNumber;
    try {
      return await this.disposalTrips.ensureTicketNumber(
        trip.organizationId,
        trip.id,
      );
    } catch (error) {
      if (error instanceof DisposalTripConflictError) {
        throw new ConflictException(error.message);
      }
      throw error;
    }
  }

  private async findVehicle(
    organizationId: string,
    vehicleId: string,
  ): Promise<Vehicle | null> {
    try {
      return await this.vehicles.findOne(vehicleId, organizationId);
    } catch (error) {
      if (error instanceof NotFoundException) return null;
      throw error;
    }
  }

  private async buildData(
    trip: DisposalTrip,
    stage: DisposalTripTicketStage,
    ticketNumber: number,
  ): Promise<TicketData> {
    const organizationId = trip.organizationId;
    const vehicle = await this.findVehicle(organizationId, trip.vehicleId);
    const clientIds = distinctIds(trip.entries.map((entry) => entry.clientId));
    const siteIds = distinctIds(
      trip.entries.map((entry) => entry.disposalSiteId),
    );
    const parameterIds = distinctIds([
      ...trip.entries.map((entry) => entry.wasteTypeId),
      ...trip.entries.flatMap((entry) =>
        entry.originId ? [entry.originId] : [],
      ),
      vehicle?.vehicleTypeId,
    ]);
    const serviceIds = distinctIds(
      trip.entries.map((entry) => entry.scheduledServiceId),
    );
    const [
      clients,
      sites,
      parameterNames,
      driverNames,
      capacity,
      services,
      ticketConfig,
      ticketFormat,
    ] = await Promise.all([
      clientIds.length > 0
        ? this.clientDirectory.findOrganizationClients(
            organizationId,
            clientIds,
          )
        : Promise.resolve({} as Record<string, DirectoryClient>),
      siteIds.length > 0
        ? this.disposalTrips.findDisposalSites(organizationId, siteIds)
        : Promise.resolve({} as Record<string, CodeNameRef>),
      this.disposalTrips.findParameterNames(organizationId, parameterIds),
      trip.driverId
        ? this.disposalTrips.findDriverNames(organizationId, [trip.driverId])
        : Promise.resolve({} as Record<string, string>),
      vehicle
        ? this.vehicleCapacity.getMaxCapacity(vehicle)
        : Promise.resolve(null),
      serviceIds.length > 0
        ? this.scheduledServices.findByIds(organizationId, serviceIds)
        : Promise.resolve([] as ScheduledService[]),
      this.ticketConfiguration(organizationId),
      getWeighingTicketFormat(this.prisma, organizationId),
    ]);
    const entryTypes = sortParkEntryTypes(services.map(parkEntryTypeOf));

    const tripClients = trip.entries.map((entry) =>
      entry.clientId ? clients[entry.clientId] : undefined,
    );
    const usesTare = trip.netWeightMethod === 'ENTRADA_TARA';
    const isExit =
      stage === 'exit' &&
      trip.entryWeight !== null &&
      (usesTare ? trip.tareWeight !== null : trip.exitWeight !== null);
    const netWeight = isExit
      ? (trip.netWeight ??
        computeNetWeight(
          trip.entryWeight as number,
          (usesTare ? trip.tareWeight : trip.exitWeight) as number,
        ))
      : null;
    const secondWeight = usesTare ? trip.tareWeight : trip.exitWeight;
    const secondWeightAt = usesTare ? trip.unloadedAt : trip.exitAt;

    return {
      header: ticketConfig.header,
      logo: ticketConfig.logo,
      fields: ticketConfig.settings.fields,
      texts: ticketConfig.settings.texts,
      wasteEnabled: ticketConfig.wasteEnabled,
      stage,
      ticketNumber: formatSequenceCode(ticketFormat, ticketNumber),
      client: joinDistinct(tripClients.map((client) => client?.name)),
      nit: joinDistinct(
        trip.entries.map(
          (entry, index) =>
            tripClients[index]?.documentNumber ?? entry.generatorDocument,
        ),
      ),
      generator: joinDistinct(trip.entries.map((entry) => entry.generatorName)),
      plate: trip.plate,
      firstWeightAt: formatTicketDateTime(trip.entryAt),
      secondWeightAtLabel: usesTare ? 'Fecha descarga' : 'Fecha Peso 2',
      secondWeightAt: isExit
        ? formatTicketDateTime(secondWeightAt)
        : TICKET_EMPTY_VALUE,
      firstWeight: formatTicketWeight(trip.entryWeight),
      secondWeightLabel: usesTare ? 'Tara vehículo' : 'Peso 2',
      secondWeight: isExit
        ? formatTicketWeight(secondWeight)
        : TICKET_EMPTY_VALUE,
      netWeight: formatTicketWeight(netWeight),
      netWeightMethod: NET_WEIGHT_METHOD_LABEL[
        trip.netWeightMethod ?? 'ENTRADA_SALIDA'
      ].replace(/[–−]/g, '-'),
      allocation:
        (isExit &&
          trip.entries
            .flatMap((entry, index) =>
              entry.allocatedNetWeight === null
                ? []
                : [
                    `${parameterNames[entry.wasteTypeId] ?? 'Residuo'} · ${
                      tripClients[index]?.name ?? entry.generatorName
                    }: ${formatTicketWeight(entry.allocatedNetWeight)}`,
                  ],
            )
            .join(', ')) ||
        TICKET_EMPTY_VALUE,
      vehicleType: vehicle?.vehicleTypeId
        ? (parameterNames[vehicle.vehicleTypeId] ?? TICKET_EMPTY_VALUE)
        : TICKET_EMPTY_VALUE,
      capacity: capacity
        ? formatTicketQuantity(capacity.value, capacity.unit)
        : TICKET_EMPTY_VALUE,
      driver: trip.driverId
        ? (driverNames[trip.driverId] ?? TICKET_NO_DRIVER_VALUE)
        : TICKET_NO_DRIVER_VALUE,
      product: joinDistinct(
        trip.entries.map((entry) => parameterNames[entry.wasteTypeId]),
      ),
      entryType:
        entryTypes.length > 0
          ? entryTypes.map((type) => PARK_ENTRY_TYPE_LABEL[type]).join(' / ')
          : TICKET_EMPTY_VALUE,
      origin: joinDistinct(
        trip.entries.map(
          (entry) =>
            entry.originAddress ??
            (entry.originId ? parameterNames[entry.originId] : undefined),
        ),
      ),
      destination: joinDistinct(
        trip.entries.map((entry) =>
          entry.disposalSiteId ? sites[entry.disposalSiteId]?.name : null,
        ),
      ),
      note: trip.observations?.trim() || TICKET_EMPTY_VALUE,
      verificationUrl: buildTicketVerificationUrl(
        this.config.get<string>('WEB_URL') ?? 'http://localhost:5173',
        trip.id,
      ),
    };
  }
}
