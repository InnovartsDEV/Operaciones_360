import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../platform/prisma/prisma.service';
import { RoleOverrideRepositoryPort } from '../../domain/ports/role-override.repository.port';

@Injectable()
export class PrismaRoleOverrideRepository implements RoleOverrideRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async upsert(
    organizationId: string,
    role: string,
    permission: Record<string, string[]>,
  ): Promise<void> {
    const permissionJson = JSON.stringify(permission);
    await this.prisma.rolePermissionOverride.upsert({
      where: { organizationId_role: { organizationId, role } },
      update: { permission: permissionJson },
      create: { organizationId, role, permission: permissionJson },
    });
  }
}
