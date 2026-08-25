import { Injectable } from '@nestjs/common';
import type {
  CreateTransportationCompany,
  UpdateTransportationCompany,
} from '@repo/shared';
import { PrismaService } from '../../../../../prisma/prisma.service';
import { TransportationCompany } from '../../domain/entities/transportation-company.entity';
import { TransportationCompanyRepositoryPort } from '../../domain/ports/transportation-company.repository.port';

@Injectable()
export class PrismaTransportationCompanyRepository
  implements TransportationCompanyRepositoryPort
{
  constructor(private readonly prisma: PrismaService) {}

  create(
    organizationId: string,
    dto: CreateTransportationCompany,
  ): Promise<TransportationCompany> {
    return this.prisma.transportationCompany.create({
      data: {
        organizationId,
        name: dto.name,
        email: dto.email,
        phone: dto.phone ?? null,
        typeDocument: dto.typeDocument,
        numberDocument: dto.numberDocument,
        country: dto.country,
        deparment: dto.deparment,
        city: dto.city,
        address: dto.address,
      },
    });
  }

  findAll(organizationId: string): Promise<TransportationCompany[]> {
    return this.prisma.transportationCompany.findMany({
      where: { organizationId, deletedAt: null },
      orderBy: { createdAt: 'asc' },
    });
  }

  findById(id: string): Promise<TransportationCompany | null> {
    return this.prisma.transportationCompany.findUnique({
      where: { id, deletedAt: null },
    });
  }

  update(
    id: string,
    dto: UpdateTransportationCompany,
  ): Promise<TransportationCompany> {
    return this.prisma.transportationCompany.update({
      where: { id },
      data: {
        name: dto.name,
        email: dto.email,
        phone: dto.phone,
        typeDocument: dto.typeDocument,
        numberDocument: dto.numberDocument,
        country: dto.country,
        deparment: dto.deparment,
        city: dto.city,
        address: dto.address,
      },
    });
  }

  setActive(id: string, isActive: boolean): Promise<TransportationCompany> {
    return this.prisma.transportationCompany.update({
      where: { id },
      data: { isActive },
    });
  }

  remove(id: string): Promise<TransportationCompany> {
    return this.prisma.transportationCompany.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }
}
