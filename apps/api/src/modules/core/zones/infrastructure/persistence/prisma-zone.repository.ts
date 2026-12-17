import { Injectable } from '@nestjs/common';
import type { CreateZone, UpdateZone } from '@repo/shared';
import { PrismaService } from '../../../../platform/prisma/prisma.service';
import { Zone } from '../../domain/entities/zone.entity';
import { ZoneRepositoryPort } from '../../domain/ports/zone.repository.port';

@Injectable()
export class PrismaZoneRepository implements ZoneRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  create(organizationId: string, dto: CreateZone): Promise<Zone> {
    return this.prisma.nodo.create({
      data: {
        organizationId,
        categoria: 'ZONA',
        name: dto.name,
        parentId: dto.parentId ?? null,
        active: dto.active,
      },
    });
  }

  findAll(organizationId: string): Promise<Zone[]> {
    return this.prisma.nodo.findMany({
      where: {
        organizationId,
        categoria: 'ZONA',
        deletedAt: null,
      },
      orderBy: { createdAt: 'asc' },
    });
  }

  findById(id: string): Promise<Zone | null> {
    return this.prisma.nodo.findFirst({
      where: { id, categoria: 'ZONA', deletedAt: null },
    });
  }

  update(id: string, dto: UpdateZone): Promise<Zone> {
    return this.prisma.nodo.update({
      where: { id },
      data: {
        name: dto.name,
        parentId: dto.parentId,
        active: dto.active,
      },
    });
  }

  remove(id: string): Promise<Zone> {
    return this.prisma.$transaction(async (tx) => {
      await tx.nodo.updateMany({
        where: { parentId: id },
        data: { parentId: null },
      });
      return tx.nodo.update({
        where: { id },
        data: { deletedAt: new Date() },
      });
    });
  }
}
