import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { Role } from '../../domain/entities/role.entity';
import { RoleRepositoryPort } from '../../domain/ports/role.repository.port';

interface OrganizationRoleRow {
  id: string;
  organizationId: string;
  role: string;
  permission: string;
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

  private toDomain(row: OrganizationRoleRow): Role {
    return {
      id: row.id,
      organizationId: row.organizationId,
      name: row.role,
      isCustom: true,
      permission: JSON.parse(row.permission) as Record<string, string[]>,
    };
  }
}
