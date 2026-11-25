import { Injectable } from '@nestjs/common';
import type { CreateDisposalSite, UpdateDisposalSite } from '@repo/shared';
import { PrismaService } from '../../../../platform/prisma/prisma.service';
import { DisposalSite } from '../../domain/entities/disposal-site.entity';
import { DisposalSiteRepositoryPort } from '../../domain/ports/disposal-site.repository.port';

const FACILITY = 'FACILITY' as const;

const SITE_SELECT = {
  id: true,
  organizationId: true,
  code: true,
  name: true,
  address: true,
  schedule: true,
  capacity: true,
  lat: true,
  lng: true,
  active: true,
  requiresUnloadConfirmation: true,
  deletedAt: true,
  createdAt: true,
  updatedAt: true,
} as const;

@Injectable()
export class PrismaDisposalSiteRepository implements DisposalSiteRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  create(
    organizationId: string,
    dto: CreateDisposalSite,
  ): Promise<DisposalSite> {
    return this.prisma.location.create({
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
        kind: FACILITY,
        requiresUnloadConfirmation: dto.requiresUnloadConfirmation,
      },
      select: SITE_SELECT,
    });
  }

  findAll(organizationId: string): Promise<DisposalSite[]> {
    return this.prisma.location.findMany({
      where: { organizationId, kind: FACILITY, deletedAt: null },
      select: SITE_SELECT,
      orderBy: { createdAt: 'asc' },
    });
  }

  findById(id: string): Promise<DisposalSite | null> {
    return this.prisma.location.findUnique({
      where: { id, kind: FACILITY, deletedAt: null },
      select: SITE_SELECT,
    });
  }

  findByCode(
    organizationId: string,
    code: string,
  ): Promise<DisposalSite | null> {
    return this.prisma.location.findFirst({
      where: { organizationId, code, kind: FACILITY, deletedAt: null },
      select: SITE_SELECT,
    });
  }

  update(id: string, dto: UpdateDisposalSite): Promise<DisposalSite> {
    return this.prisma.location.update({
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
        requiresUnloadConfirmation: dto.requiresUnloadConfirmation,
      },
      select: SITE_SELECT,
    });
  }

  remove(id: string): Promise<DisposalSite> {
    return this.prisma.location.update({
      where: { id },
      data: { deletedAt: new Date() },
      select: SITE_SELECT,
    });
  }
}
