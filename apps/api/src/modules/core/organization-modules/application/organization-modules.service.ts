import { Injectable, NotFoundException } from '@nestjs/common';
import {
  ORGANIZATION_MODULES,
  withCompanionModules,
  type OrganizationModuleCode,
  type OrganizationModules,
} from '@repo/shared';
import { PrismaService } from '../../../platform/prisma/prisma.service';
import {
  getEnabledModules,
  invalidateOrganizationModules,
} from '../../../../lib/organization-modules';

function sortModules(
  modules: Iterable<OrganizationModuleCode>,
): OrganizationModuleCode[] {
  const set = new Set(modules);
  return ORGANIZATION_MODULES.filter((module) => set.has(module));
}

@Injectable()
export class OrganizationModulesService {
  constructor(private readonly prisma: PrismaService) {}

  async find(organizationId: string): Promise<OrganizationModules> {
    const [modules, integration] = await Promise.all([
      getEnabledModules(this.prisma, organizationId),
      this.prisma.organizationIntegration.findUnique({
        where: {
          organizationId_provider: { organizationId, provider: 'SIESA' },
        },
        select: { enabled: true },
      }),
    ]);
    return {
      modules: sortModules(modules),
      siesaEnabled: integration?.enabled ?? false,
    };
  }

  async replace(
    organizationId: string,
    modules: OrganizationModuleCode[],
  ): Promise<OrganizationModules> {
    const organization = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      select: { id: true },
    });
    if (!organization) {
      throw new NotFoundException('Organización no encontrada.');
    }
    const wanted = new Set(withCompanionModules(modules));
    await this.prisma.$transaction(
      ORGANIZATION_MODULES.map((module) =>
        this.prisma.organizationModule.upsert({
          where: { organizationId_module: { organizationId, module } },
          create: { organizationId, module, enabled: wanted.has(module) },
          update: { enabled: wanted.has(module) },
        }),
      ),
    );
    invalidateOrganizationModules(organizationId);
    return this.find(organizationId);
  }
}
