import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../platform/prisma/prisma.service';
import { Role } from '../../domain/entities/role.entity';
import { RoleRepositoryPort } from '../../domain/ports/role.repository.port';

interface OrganizationRoleRow {
  id: string;
  organizationId: string;
  role: string;
  permission: string;
  active: boolean;
}

@Injectable()
export class PrismaRoleRepository implements RoleRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(organizationId: string): Promise<Role[]> {
    const rows = await this.prisma.organizationRole.findMany({
      where: { organizationId },
      orderBy: { createdAt: 'asc' },
    });

    return rows.map((row) => this.toDomain(row));
  }

  async findById(id: string): Promise<Role | null> {
    const row = await this.prisma.organizationRole.findUnique({
      where: { id },
    });
    return row ? this.toDomain(row) : null;
  }

  async setActive(id: string, active: boolean): Promise<Role> {
    const row = await this.prisma.organizationRole.update({
      where: { id },
      data: { active },
    });
    return this.toDomain(row);
  }

  private toDomain(row: OrganizationRoleRow): Role {
    return {
      id: row.id,
      organizationId: row.organizationId,
      name: row.role,
      isCustom: true,
      active: row.active,
      permission: JSON.parse(row.permission) as Record<string, string[]>,
    };
  }
}
