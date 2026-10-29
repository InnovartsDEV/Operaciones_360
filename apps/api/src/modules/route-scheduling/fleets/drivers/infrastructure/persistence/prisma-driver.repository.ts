import { Injectable } from '@nestjs/common';
import type {
  CreateDriver,
  FleetOwnerFilter,
  UpdateDriver,
} from '@repo/shared';
import { PrismaService } from '../../../../../prisma/prisma.service';
import { Driver } from '../../domain/entities/driver.entity';
import { DriverRepositoryPort } from '../../domain/ports/driver.repository.port';

const CREW_INCLUDE = {
  crewMembers: { orderBy: { createdAt: 'asc' as const } },
};

@Injectable()
export class PrismaDriverRepository implements DriverRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  create(organizationId: string, dto: CreateDriver): Promise<Driver> {
    return this.prisma.drivers.create({
      data: {
        organizationId,
        name: dto.name,
        email: dto.email,
        phone: dto.phone ?? null,
        typeDocument: dto.typeDocument,
        numberDocument: dto.numberDocument,
        companyId: dto.companyId ?? null,
      },
      include: CREW_INCLUDE,
    });
  }

  findAll(
    organizationId: string,
    owner: FleetOwnerFilter = 'all',
  ): Promise<Driver[]> {
    return this.prisma.drivers.findMany({
      where: {
        organizationId,
        deletedAt: null,
        ...(owner === 'bioger' ? { clientId: null } : {}),
        ...(owner === 'clients' ? { clientId: { not: null } } : {}),
      },
      orderBy: { createdAt: 'asc' },
      include: CREW_INCLUDE,
    });
  }

  findById(id: string): Promise<Driver | null> {
    return this.prisma.drivers.findUnique({
      where: { id, deletedAt: null },
      include: CREW_INCLUDE,
    });
  }

  findByDocument(
    organizationId: string,
    typeDocument: string,
    numberDocument: string,
  ): Promise<Driver | null> {
    return this.prisma.drivers.findFirst({
      where: {
        organizationId,
        clientId: null,
        typeDocument,
        numberDocument,
        deletedAt: null,
      },
      include: CREW_INCLUDE,
    });
  }

  update(id: string, dto: UpdateDriver): Promise<Driver> {
    return this.prisma.drivers.update({
      where: { id },
      data: {
        name: dto.name,
        email: dto.email,
        phone: dto.phone,
        typeDocument: dto.typeDocument,
        numberDocument: dto.numberDocument,
        companyId: dto.companyId,
      },
      include: CREW_INCLUDE,
    });
  }

  setActive(id: string, isActive: boolean): Promise<Driver> {
    return this.prisma.drivers.update({
      where: { id },
      data: { isActive },
      include: CREW_INCLUDE,
    });
  }

  remove(id: string): Promise<Driver> {
    return this.prisma.drivers.update({
      where: { id },
      data: { deletedAt: new Date() },
      include: CREW_INCLUDE,
    });
  }
}
