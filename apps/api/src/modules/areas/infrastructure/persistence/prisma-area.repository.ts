import { Injectable } from '@nestjs/common';
import type { CreateArea, UpdateArea } from '@repo/shared';
import { PrismaService } from '../../../prisma/prisma.service';
import { Area } from '../../domain/entities/area.entity';
import { AreaRepositoryPort } from '../../domain/ports/area.repository.port';

@Injectable()
export class PrismaAreaRepository implements AreaRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  create(organizationId: string, dto: CreateArea): Promise<Area> {
    return this.prisma.area.create({
      data: {
        organizationId,
        code: dto.code,
        name: dto.name,
        description: dto.description,
        parentId: dto.parentId ?? null,
        active: dto.active,
      },
    });
  }

  findAll(organizationId: string): Promise<Area[]> {
    return this.prisma.area.findMany({
      where: { organizationId, deletedAt: null },
      orderBy: { createdAt: 'asc' },
    });
  }

  findById(id: string): Promise<Area | null> {
    return this.prisma.area.findUnique({ where: { id, deletedAt: null } });
  }

  update(id: string, dto: UpdateArea): Promise<Area> {
    return this.prisma.area.update({
      where: { id },
      data: {
        code: dto.code,
        name: dto.name,
        description: dto.description,
        parentId: dto.parentId,
        active: dto.active,
      },
    });
  }

  remove(id: string): Promise<Area> {
    return this.prisma.$transaction(async (tx) => {
      // Promote children to root and unassign members so nothing dangles
      // under a soft-deleted area.
      await tx.area.updateMany({
        where: { parentId: id },
        data: { parentId: null },
      });
      await tx.member.updateMany({
        where: { areaId: id },
        data: { areaId: null },
      });
      return tx.area.update({
        where: { id },
        data: { deletedAt: new Date() },
      });
    });
  }
}
