import { Injectable } from '@nestjs/common';
import type { CreateDisposalSite, UpdateDisposalSite } from '@repo/shared';
import { PrismaService } from '../../../../prisma/prisma.service';
import {
  DisposalSite,
  DisposalSiteWasteTypeLink,
} from '../../domain/entities/disposal-site.entity';
import { DisposalSiteRepositoryPort } from '../../domain/ports/disposal-site.repository.port';

const WASTE_TYPE_SELECT = {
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

  async findAll(organizationId: string): Promise<DisposalSite[]> {
    const sites = await this.prisma.disposalSite.findMany({
      where: { organizationId, deletedAt: null },
      orderBy: { createdAt: 'asc' },
      include: {
        wasteTypes: {
          include: { wasteType: { select: WASTE_TYPE_SELECT } },
        },
      },
    });
    return sites.map(mapSite);
  }

  async findById(id: string): Promise<DisposalSite | null> {
    const site = await this.prisma.disposalSite.findUnique({
      where: { id, deletedAt: null },
      include: {
        wasteTypes: {
          include: { wasteType: { select: WASTE_TYPE_SELECT } },
        },
      },
    });
    return site ? mapSite(site) : null;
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

  async listWasteTypes(id: string): Promise<DisposalSiteWasteTypeLink[]> {
    const links = await this.prisma.disposalSiteWasteType.findMany({
      where: { disposalSiteId: id },
      include: { wasteType: { select: WASTE_TYPE_SELECT } },
    });
    return links.map(mapLink);
  }

  assignWasteType(id: string, wasteTypeId: string): Promise<void> {
    return this.prisma.disposalSiteWasteType
      .upsert({
        where: { wasteTypeId },
        create: { wasteTypeId, disposalSiteId: id },
        update: { disposalSiteId: id },
      })
      .then(() => undefined);
  }

  unassignWasteType(id: string, wasteTypeId: string): Promise<void> {
    return this.prisma.disposalSiteWasteType
      .deleteMany({
        where: { wasteTypeId, disposalSiteId: id },
      })
      .then(() => undefined);
  }
}

function mapLink(link: {
  id: string;
  wasteTypeId: string;
  wasteType: { id: string; code: string; name: string };
}): DisposalSiteWasteTypeLink {
  return {
    id: link.id,
    wasteTypeId: link.wasteTypeId,
    wasteType: {
      id: link.wasteType.id,
      code: link.wasteType.code,
      name: link.wasteType.name,
    },
  };
}

function mapSite(site: {
  id: string;
  organizationId: string;
  code: string;
  name: string;
  address: string | null;
  schedule: string | null;
  capacity: number | null;
  lat: number | null;
  lng: number | null;
  active: boolean;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  wasteTypes?: {
    id: string;
    wasteTypeId: string;
    wasteType: { id: string; code: string; name: string };
  }[];
}): DisposalSite {
  return {
    id: site.id,
    organizationId: site.organizationId,
    code: site.code,
    name: site.name,
    address: site.address,
    schedule: site.schedule,
    capacity: site.capacity,
    lat: site.lat,
    lng: site.lng,
    active: site.active,
    deletedAt: site.deletedAt,
    createdAt: site.createdAt,
    updatedAt: site.updatedAt,
    wasteTypes: site.wasteTypes?.map(mapLink),
  };
}
