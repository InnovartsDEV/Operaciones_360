import { Injectable } from '@nestjs/common';
import type { CreateDriver, UpdateDriver } from '@repo/shared';
import { PrismaService } from '../../../../../prisma/prisma.service';
import { Driver } from '../../domain/entities/driver.entity';
import { DriverRepositoryPort } from '../../domain/ports/driver.repository.port';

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
    });
  }

  findAll(organizationId: string): Promise<Driver[]> {
    return this.prisma.drivers.findMany({
      where: { organizationId, deletedAt: null },
      orderBy: { createdAt: 'asc' },
    });
  }

  findById(id: string): Promise<Driver | null> {
    return this.prisma.drivers.findUnique({ where: { id, deletedAt: null } });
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
    });
  }

  setActive(id: string, isActive: boolean): Promise<Driver> {
    return this.prisma.drivers.update({ where: { id }, data: { isActive } });
  }

  remove(id: string): Promise<Driver> {
    return this.prisma.drivers.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }
}
