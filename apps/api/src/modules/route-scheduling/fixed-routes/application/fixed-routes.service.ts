import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import type { CreateFixedRoute, UpdateFixedRoute } from '@repo/shared';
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
  type FixedRouteFilters,
  type FixedRouteRepositoryPort,
} from '../domain/ports/fixed-route.repository.port';
import {
  VEHICLE_REPOSITORY,
  type VehicleRepositoryPort,
} from '../../vehicles/domain/ports/vehicle.repository.port';
import {
  DISPOSAL_SITE_REPOSITORY,
  type DisposalSiteRepositoryPort,
} from '../../../parameters/disposal-sites/domain/ports/disposal-site.repository.port';
import {
  DRIVER_REPOSITORY,
  type DriverRepositoryPort,
} from '../../fleets/drivers/domain/ports/driver.repository.port';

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
    @Optional()
    @Inject(RECURRING_DEMAND_PORT)
    private readonly recurringDemand?: RecurringDemandPort,
    @Optional()
    @Inject(CLIENT_FINAL_DESTINATION_PORT)
    private readonly clientFinalDestination?: ClientFinalDestinationPort,
  ) {}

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

  async create(organizationId: string, dto: CreateFixedRoute) {
    await this.assertVehicleOwned(organizationId, dto.vehicleId);
    await this.assertDriverOwned(organizationId, dto.driverId);
    if (dto.disposalSiteId) {
      await this.assertDisposalSiteOwned(organizationId, dto.disposalSiteId);
    }
    return this.fixedRouteRepository.create(organizationId, dto);
  }

  findAll(organizationId: string, filters: FixedRouteFilters) {
    return this.fixedRouteRepository.findAll(organizationId, filters);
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

  async update(id: string, organizationId: string, dto: UpdateFixedRoute) {
    await this.findOwned(id, organizationId);

    if (dto.vehicleId) {
      await this.assertVehicleOwned(organizationId, dto.vehicleId);
    }
    if (dto.driverId) {
      await this.assertDriverOwned(organizationId, dto.driverId);
    }
    if (dto.disposalSiteId) {
      await this.assertDisposalSiteOwned(organizationId, dto.disposalSiteId);
    }

    let fixedRoute = await this.fixedRouteRepository.update(id, {
      vehicleId: dto.vehicleId,
      driverId: dto.driverId,
      disposalSiteId: dto.disposalSiteId,
      name: dto.name,
      weekdays: dto.weekdays,
    });

    if (dto.stops) {
      fixedRoute = await this.fixedRouteRepository.replaceStops(id, dto.stops);
    }

    if (dto.crew) {
      fixedRoute = await this.fixedRouteRepository.replaceCrew(id, dto.crew);
    }

    return fixedRoute;
  }

  async remove(id: string, organizationId: string) {
    await this.findOwned(id, organizationId);
    return this.fixedRouteRepository.remove(id);
  }

  async setActive(id: string, organizationId: string, isActive: boolean) {
    await this.findOwned(id, organizationId);
    return this.fixedRouteRepository.setActive(id, isActive);
  }

  private async assertVehicleOwned(organizationId: string, vehicleId: string) {
    const vehicle = await this.vehicleRepository.findById(vehicleId);

    if (!vehicle || vehicle.organizationId !== organizationId) {
      throw new BadRequestException('Vehicle not found');
    }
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

  private async assertDriverOwned(organizationId: string, driverId: string) {
    const driver = await this.driverRepository.findById(driverId);

    if (!driver || driver.organizationId !== organizationId) {
      throw new BadRequestException('Driver not found');
    }
  }
}
