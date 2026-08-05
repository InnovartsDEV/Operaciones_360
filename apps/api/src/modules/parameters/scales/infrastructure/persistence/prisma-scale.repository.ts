import { Injectable } from '@nestjs/common';
import type { CreateScale, UpdateScale } from '@repo/shared';
import { PrismaService } from '../../../../prisma/prisma.service';
import { Scale } from '../../domain/entities/scale.entity';
import { ScaleRepositoryPort } from '../../domain/ports/scale.repository.port';

@Injectable()
export class PrismaScaleRepository implements ScaleRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  create(organizationId: string, dto: CreateScale): Promise<Scale> {
    return this.prisma.scale.create({
      data: {
        organizationId,
        code: dto.code,
        name: dto.name,
        maxCapacity: dto.maxCapacity,
        disposalSiteId: dto.disposalSiteId,
        active: dto.active,
      },
    });
  }

  findAll(organizationId: string): Promise<Scale[]> {
    return this.prisma.scale.findMany({
      where: { organizationId, deletedAt: null },
      orderBy: { createdAt: 'asc' },
    });
  }

  findById(id: string): Promise<Scale | null> {
    return this.prisma.scale.findUnique({ where: { id, deletedAt: null } });
  }

  findByCode(organizationId: string, code: string): Promise<Scale | null> {
    return this.prisma.scale.findFirst({
      where: { organizationId, code, deletedAt: null },
    });
  }

  update(id: string, dto: UpdateScale): Promise<Scale> {
    return this.prisma.scale.update({
      where: { id },
      data: {
        code: dto.code,
        name: dto.name,
        maxCapacity: dto.maxCapacity,
        disposalSiteId: dto.disposalSiteId,
        active: dto.active,
      },
    });
  }

  remove(id: string): Promise<Scale> {
    return this.prisma.scale.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }
}
