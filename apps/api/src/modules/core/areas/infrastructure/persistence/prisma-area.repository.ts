import { Injectable } from '@nestjs/common';
import type { CreateArea, UpdateArea } from '@repo/shared';
import { PrismaService } from '../../../../platform/prisma/prisma.service';
import { Area } from '../../domain/entities/area.entity';
import { AreaRepositoryPort } from '../../domain/ports/area.repository.port';

@Injectable()
export class PrismaAreaRepository implements AreaRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  create(organizationId: string, dto: CreateArea): Promise<Area> {
    return this.prisma.nodo.create({
      data: {
        organizationId,
        categoria: 'AREA',
        name: dto.name,
        parentId: dto.parentId ?? null,
        active: dto.active,
      },
    });
  }

  findAll(organizationId: string): Promise<Area[]> {
    return this.prisma.nodo.findMany({
      where: {
        organizationId,
        categoria: 'AREA',
        deletedAt: null,
      },
      orderBy: { createdAt: 'asc' },
    });
  }

  findById(id: string): Promise<Area | null> {
    return this.prisma.nodo.findFirst({
      where: { id, categoria: 'AREA', deletedAt: null },
    });
  }

  update(id: string, dto: UpdateArea): Promise<Area> {
    return this.prisma.nodo.update({
      where: { id },
      data: {
        name: dto.name,
        parentId: dto.parentId,
        active: dto.active,
      },
    });
  }

  remove(id: string): Promise<Area> {
    return this.prisma.$transaction(async (tx) => {
      await tx.nodo.updateMany({
        where: { parentId: id },
        data: { parentId: null },
      });
      await tx.member.updateMany({
        where: { areaId: id },
        data: { areaId: null },
      });
      return tx.nodo.update({
        where: { id },
        data: { deletedAt: new Date() },
      });
    });
  }
}
