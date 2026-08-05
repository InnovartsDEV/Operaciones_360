import { Injectable } from '@nestjs/common';
import type { CreateDisposalSite, UpdateDisposalSite } from '@repo/shared';
import { PrismaService } from '../../../../prisma/prisma.service';
import { DisposalSite } from '../../domain/entities/disposal-site.entity';
import { DisposalSiteRepositoryPort } from '../../domain/ports/disposal-site.repository.port';

@Injectable()
export class PrismaDisposalSiteRepository implements DisposalSiteRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  create(
    organizationId: string,
    dto: CreateDisposalSite,
  ): Promise<DisposalSite> {
    return this.prisma.disposalSite.create({
      data: {
        organizationId,
        code: dto.code,
        name: dto.name,
        address: dto.address,
        schedule: dto.schedule,
        capacity: dto.capacity,
        active: dto.active,
      },
    });
  }

  findAll(organizationId: string): Promise<DisposalSite[]> {
    return this.prisma.disposalSite.findMany({
      where: { organizationId, deletedAt: null },
      orderBy: { createdAt: 'asc' },
    });
  }

  findById(id: string): Promise<DisposalSite | null> {
    return this.prisma.disposalSite.findUnique({
      where: { id, deletedAt: null },
    });
  }

  findByCode(
    organizationId: string,
    code: string,
  ): Promise<DisposalSite | null> {
    return this.prisma.disposalSite.findFirst({
      where: { organizationId, code, deletedAt: null },
    });
  }

  update(id: string, dto: UpdateDisposalSite): Promise<DisposalSite> {
    return this.prisma.disposalSite.update({
      where: { id },
      data: {
        code: dto.code,
        name: dto.name,
        address: dto.address,
        schedule: dto.schedule,
        capacity: dto.capacity,
        active: dto.active,
      },
    });
  }

  remove(id: string): Promise<DisposalSite> {
    return this.prisma.disposalSite.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }
}
