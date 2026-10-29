import { Injectable } from '@nestjs/common';
import type {
  CreateDriverCrewMember,
  UpdateDriverCrewMember,
} from '@repo/shared';
import { PrismaService } from '../../../../../prisma/prisma.service';
import { DriverCrewMember } from '../../domain/entities/driver-crew-member.entity';
import { DriverCrewMemberRepositoryPort } from '../../domain/ports/driver-crew-member.repository.port';

@Injectable()
export class PrismaDriverCrewMemberRepository implements DriverCrewMemberRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  create(
    organizationId: string,
    dto: CreateDriverCrewMember,
  ): Promise<DriverCrewMember> {
    return this.prisma.driverCrewMember.create({
      data: {
        organizationId,
        driverId: dto.driverId ?? null,
        name: dto.name,
        documentNumber: dto.documentNumber,
        role: dto.role ?? null,
        email: dto.email ?? null,
      },
    });
  }

  findAll(organizationId: string): Promise<DriverCrewMember[]> {
    return this.prisma.driverCrewMember.findMany({
      where: { organizationId },
      orderBy: { createdAt: 'asc' },
    });
  }

  findById(id: string): Promise<DriverCrewMember | null> {
    return this.prisma.driverCrewMember.findUnique({ where: { id } });
  }

  findByDocument(
    organizationId: string,
    documentNumber: string,
  ): Promise<DriverCrewMember | null> {
    return this.prisma.driverCrewMember.findFirst({
      where: { organizationId, documentNumber },
    });
  }

  update(id: string, dto: UpdateDriverCrewMember): Promise<DriverCrewMember> {
    return this.prisma.driverCrewMember.update({
      where: { id },
      data: {
        driverId: dto.driverId,
        name: dto.name,
        documentNumber: dto.documentNumber,
        role: dto.role,
        email: dto.email,
      },
    });
  }

  async remove(id: string): Promise<void> {
    await this.prisma.driverCrewMember.delete({ where: { id } });
  }
}
