import { Injectable } from '@nestjs/common';
import type {
  CreateTransportationCompany,
  UpdateTransportationCompany,
} from '@repo/shared';
import { PrismaService } from '../../../../../prisma/prisma.service';
import { TransportationCompany } from '../../domain/entities/transportation-company.entity';
import { TransportationCompanyRepositoryPort } from '../../domain/ports/transportation-company.repository.port';

const include = { phones: true, emails: true } as const;

@Injectable()
export class PrismaTransportationCompanyRepository implements TransportationCompanyRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  create(
    organizationId: string,
    dto: CreateTransportationCompany,
  ): Promise<TransportationCompany> {
    return this.prisma.transportationCompany.create({
      data: {
        organizationId,
        name: dto.name,
        typeDocument: dto.typeDocument,
        numberDocument: dto.numberDocument,
        country: dto.country,
        deparment: dto.deparment,
        city: dto.city,
        address: dto.address,
        phones: { create: dto.phones },
        emails: { create: dto.emails },
      },
      include,
    }) as unknown as Promise<TransportationCompany>;
  }

  findAll(organizationId: string): Promise<TransportationCompany[]> {
    return this.prisma.transportationCompany.findMany({
      where: { organizationId, deletedAt: null },
      orderBy: { createdAt: 'asc' },
      include,
    }) as unknown as Promise<TransportationCompany[]>;
  }

  findById(id: string): Promise<TransportationCompany | null> {
    return this.prisma.transportationCompany.findUnique({
      where: { id, deletedAt: null },
      include,
    }) as unknown as Promise<TransportationCompany | null>;
  }

  findByDocument(
    organizationId: string,
    typeDocument: string,
    numberDocument: string,
  ): Promise<TransportationCompany | null> {
    return this.prisma.transportationCompany.findFirst({
      where: {
        organizationId,
        typeDocument: typeDocument as TransportationCompany['typeDocument'],
        numberDocument,
        deletedAt: null,
      },
      include,
    }) as unknown as Promise<TransportationCompany | null>;
  }

  update(
    id: string,
    dto: UpdateTransportationCompany,
  ): Promise<TransportationCompany> {
    return this.prisma.transportationCompany.update({
      where: { id },
      data: {
        name: dto.name,
        typeDocument: dto.typeDocument,
        numberDocument: dto.numberDocument,
        country: dto.country,
        deparment: dto.deparment,
        city: dto.city,
        address: dto.address,
        ...(dto.phones
          ? { phones: { deleteMany: {}, create: dto.phones } }
          : {}),
        ...(dto.emails
          ? { emails: { deleteMany: {}, create: dto.emails } }
          : {}),
      },
      include,
    }) as unknown as Promise<TransportationCompany>;
  }

  setActive(id: string, isActive: boolean): Promise<TransportationCompany> {
    return this.prisma.transportationCompany.update({
      where: { id },
      data: { isActive },
      include,
    }) as unknown as Promise<TransportationCompany>;
  }

  remove(id: string): Promise<TransportationCompany> {
    return this.prisma.transportationCompany.update({
      where: { id },
      data: { deletedAt: new Date() },
      include,
    }) as unknown as Promise<TransportationCompany>;
  }
}
