import { Injectable } from '@nestjs/common';
import type { CreateZone, UpdateZone } from '@repo/shared';
import { PrismaService } from '../../../../prisma/prisma.service';
import { Zone } from '../../domain/entities/zone.entity';
import { ZoneRepositoryPort } from '../../domain/ports/zone.repository.port';

@Injectable()
export class PrismaZoneRepository implements ZoneRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  create(organizationId: string, dto: CreateZone): Promise<Zone> {
    return this.prisma.zone.create({
      data: {
        organizationId,
        code: dto.code,
        name: dto.name,
        description: dto.description,
        boundary: dto.boundary,
        parentId: dto.parentId ?? null,
        active: dto.active,
      },
    });
  }

  findAll(organizationId: string): Promise<Zone[]> {
    return this.prisma.zone.findMany({
      where: { organizationId, deletedAt: null },
      orderBy: { createdAt: 'asc' },
    });
  }

  findById(id: string): Promise<Zone | null> {
    return this.prisma.zone.findUnique({ where: { id, deletedAt: null } });
  }

  findByCode(organizationId: string, code: string): Promise<Zone | null> {
    return this.prisma.zone.findFirst({
      where: { organizationId, code, deletedAt: null },
    });
  }

  update(id: string, dto: UpdateZone): Promise<Zone> {
    return this.prisma.zone.update({
      where: { id },
      data: {
        code: dto.code,
        name: dto.name,
        description: dto.description,
        boundary: dto.boundary,
        parentId: dto.parentId,
        active: dto.active,
      },
    });
  }

  remove(id: string): Promise<Zone> {
    return this.prisma.$transaction(async (tx) => {
      // Promote children to root so nothing dangles under a soft-deleted
      // zone.
      await tx.zone.updateMany({
        where: { parentId: id },
        data: { parentId: null },
      });
      return tx.zone.update({
        where: { id },
        data: { deletedAt: new Date() },
      });
    });
  }
}
