import { ForbiddenException, Injectable } from '@nestjs/common';
import type { CreateGenerator } from '@repo/shared';
import { PrismaService } from '../../../platform/prisma/prisma.service';
import { ClientGeneratorsService } from '../../../route-scheduling/fleets/client-generators/application/client-generators.service';

@Injectable()
export class ClientPortalGeneratorsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly generators: ClientGeneratorsService,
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

  async list(userId: string, organizationId: string) {
    const clientId = await this.requireClientId(userId, organizationId);
    return this.generators.list(organizationId, clientId);
  }

  async documentTypes(userId: string, organizationId: string) {
    await this.requireClientId(userId, organizationId);
    return this.generators.documentTypes(organizationId);
  }

  async add(userId: string, organizationId: string, dto: CreateGenerator) {
    const clientId = await this.requireClientId(userId, organizationId);
    return this.generators.add(organizationId, clientId, dto);
  }

  async remove(userId: string, organizationId: string, generatorId: string) {
    const clientId = await this.requireClientId(userId, organizationId);
    await this.generators.remove(organizationId, clientId, generatorId);
    return { removed: true };
  }
}
