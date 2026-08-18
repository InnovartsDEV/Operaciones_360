import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { CreateFixedRoute, UpdateFixedRoute } from '@repo/shared';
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

@Injectable()
export class FixedRoutesService {
  constructor(
    @Inject(FIXED_ROUTE_REPOSITORY)
    private readonly fixedRouteRepository: FixedRouteRepositoryPort,
    @Inject(VEHICLE_REPOSITORY)
    private readonly vehicleRepository: VehicleRepositoryPort,
    @Inject(DISPOSAL_SITE_REPOSITORY)
    private readonly disposalSiteRepository: DisposalSiteRepositoryPort,
  ) {}

  async create(organizationId: string, dto: CreateFixedRoute) {
    await this.assertVehicleOwned(organizationId, dto.vehicleId);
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
    if (dto.disposalSiteId) {
      await this.assertDisposalSiteOwned(organizationId, dto.disposalSiteId);
    }

    let fixedRoute = await this.fixedRouteRepository.update(id, {
      vehicleId: dto.vehicleId,
      disposalSiteId: dto.disposalSiteId,
      name: dto.name,
      weekdays: dto.weekdays,
    });

    if (dto.stops) {
      fixedRoute = await this.fixedRouteRepository.replaceStops(id, dto.stops);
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
}
