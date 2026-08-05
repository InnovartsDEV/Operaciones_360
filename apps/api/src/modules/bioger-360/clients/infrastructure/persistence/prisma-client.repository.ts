import { Injectable } from '@nestjs/common';
import type { CreateClient, UpdateClient } from '@repo/shared';
import { PrismaService } from '../../../prisma/prisma.service';
import { Client } from '../../domain/entities/client.entity';
import { ClientRepositoryPort } from '../../domain/ports/client.repository.port';

@Injectable()
export class PrismaClientRepository implements ClientRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  create(organizationId: string, dto: CreateClient): Promise<Client> {
    return this.prisma.client.create({
      data: {
        organizationId,
        code: dto.code,
        name: dto.name,
        creditStatus: dto.creditStatus,
        active: dto.active,
      },
    });
  }

  findAll(organizationId: string): Promise<Client[]> {
    return this.prisma.client.findMany({
      where: { organizationId, deletedAt: null },
      orderBy: { createdAt: 'asc' },
    });
  }

  findById(id: string): Promise<Client | null> {
    return this.prisma.client.findUnique({ where: { id, deletedAt: null } });
  }

  findByCode(organizationId: string, code: string): Promise<Client | null> {
    return this.prisma.client.findFirst({
      where: { organizationId, code, deletedAt: null },
    });
  }

  update(id: string, dto: UpdateClient): Promise<Client> {
    return this.prisma.client.update({
      where: { id },
      data: {
        code: dto.code,
        name: dto.name,
        creditStatus: dto.creditStatus,
        active: dto.active,
      },
    });
  }

  remove(id: string): Promise<Client> {
    return this.prisma.client.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }
}
