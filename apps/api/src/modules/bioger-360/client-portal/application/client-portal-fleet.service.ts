import { ForbiddenException, Injectable } from '@nestjs/common';
import type {
  CreateClientDriver,
  CreateClientVehicle,
  UpdateClientDriver,
  UpdateClientVehicle,
} from '@repo/shared';
import { PrismaService } from '../../../platform/prisma/prisma.service';
import { ClientFleetService } from '../../../route-scheduling/fleets/client-fleet/application/client-fleet.service';

@Injectable()
export class ClientPortalFleetService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly fleet: ClientFleetService,
  ) {}

  private async requireClientId(
    userId: string,
    organizationId: string,
  ): Promise<string> {
    const account = await this.prisma.clientPortalAccount.findFirst({
      where: { userId, organizationId, client: { deletedAt: null } },
      select: { clientId: true },
    });
    if (!account) {
      throw new ForbiddenException(
        'No tienes acceso al portal de esta organización.',
      );
    }
    return account.clientId;
  }

  async listVehicles(userId: string, organizationId: string) {
    const clientId = await this.requireClientId(userId, organizationId);
    return this.fleet.listVehicles(organizationId, clientId);
  }

  async createVehicle(
    userId: string,
    organizationId: string,
    dto: CreateClientVehicle,
  ) {
    const clientId = await this.requireClientId(userId, organizationId);
    return this.fleet.createVehicle(organizationId, clientId, dto);
  }

  async updateVehicle(
    userId: string,
    organizationId: string,
    vehicleId: string,
    dto: UpdateClientVehicle,
  ) {
    const clientId = await this.requireClientId(userId, organizationId);
    return this.fleet.updateVehicle(organizationId, clientId, vehicleId, dto);
  }

  async setVehicleActive(
    userId: string,
    organizationId: string,
    vehicleId: string,
    isActive: boolean,
  ) {
    const clientId = await this.requireClientId(userId, organizationId);
    return this.fleet.setVehicleActive(
      organizationId,
      clientId,
      vehicleId,
      isActive,
    );
  }

  async listDrivers(userId: string, organizationId: string) {
    const clientId = await this.requireClientId(userId, organizationId);
    return this.fleet.listDrivers(organizationId, clientId);
  }

  async createDriver(
    userId: string,
    organizationId: string,
    dto: CreateClientDriver,
  ) {
    const clientId = await this.requireClientId(userId, organizationId);
    return this.fleet.createDriver(organizationId, clientId, dto);
  }

  async updateDriver(
    userId: string,
    organizationId: string,
    driverId: string,
    dto: UpdateClientDriver,
  ) {
    const clientId = await this.requireClientId(userId, organizationId);
    return this.fleet.updateDriver(organizationId, clientId, driverId, dto);
  }

  async setDriverActive(
    userId: string,
    organizationId: string,
    driverId: string,
    isActive: boolean,
  ) {
    const clientId = await this.requireClientId(userId, organizationId);
    return this.fleet.setDriverActive(
      organizationId,
      clientId,
      driverId,
      isActive,
    );
  }
}
