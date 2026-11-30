import { Injectable, NotFoundException } from '@nestjs/common';
import {
  DEFAULT_FLEET_SETTINGS,
  type FleetSettings,
  type UpdateFleetSettings,
} from '@repo/shared';
import { PrismaService } from '../../prisma/prisma.service';

const SELECT = {
  requiresPlate: true,
  requiresAxleConfiguration: true,
  requiresTareWeight: true,
} as const;

@Injectable()
export class OrganizationFleetSettingsService {
  constructor(private readonly prisma: PrismaService) {}

  async find(organizationId: string): Promise<FleetSettings> {
    const row = await this.prisma.organizationFleetSettings.findUnique({
      where: { organizationId },
      select: SELECT,
    });
    return row ?? { ...DEFAULT_FLEET_SETTINGS };
  }

  async update(
    organizationId: string,
    changes: UpdateFleetSettings,
  ): Promise<FleetSettings> {
    const organization = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      select: { id: true },
    });
    if (!organization) {
      throw new NotFoundException('Organización no encontrada.');
    }
    const current = await this.find(organizationId);
    return this.prisma.organizationFleetSettings.upsert({
      where: { organizationId },
      create: { organizationId, ...current, ...changes },
      update: changes,
      select: SELECT,
    });
  }
}
