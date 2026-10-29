import { Injectable } from '@nestjs/common';
import type {
  CreateDisposalSite,
  DisposalSiteTreatmentLink,
  UpdateDisposalSite,
} from '@repo/shared';
import { PrismaService } from '../../../../prisma/prisma.service';
import { DisposalSite } from '../../domain/entities/disposal-site.entity';
import { DisposalSiteRepositoryPort } from '../../domain/ports/disposal-site.repository.port';

const REF_SELECT = {
  id: true,
  code: true,
  name: true,
} as const;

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
        lat: dto.lat,
        lng: dto.lng,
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
        lat: dto.lat,
        lng: dto.lng,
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

  async findTreatmentLinks(id: string): Promise<DisposalSiteTreatmentLink[]> {
    const links = await this.prisma.tratamientoTipoResiduo.findMany({
      where: { disposalSiteId: id, tratamiento: { deletedAt: null } },
      select: {
        id: true,
        wasteType: { select: REF_SELECT },
        tratamiento: { select: REF_SELECT },
      },
      orderBy: [
        { wasteType: { name: 'asc' } },
        { tratamiento: { name: 'asc' } },
      ],
    });
    return links.map((link) => ({
      id: link.id,
      wasteType: link.wasteType,
      treatment: link.tratamiento,
    }));
  }

  countActiveTreatmentLinks(id: string): Promise<number> {
    return this.prisma.tratamientoTipoResiduo.count({
      where: {
        disposalSiteId: id,
        tratamiento: { deletedAt: null, active: true },
      },
    });
  }
}
