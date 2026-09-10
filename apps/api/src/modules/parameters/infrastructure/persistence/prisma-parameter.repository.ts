import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { CreateParameter, UpdateParameter } from '@repo/shared';
import { PrismaService } from '../../../prisma/prisma.service';
import { Parameter } from '../../domain/entities/parameter.entity';
import {
  ParameterListQuery,
  ParameterPage,
  ParameterRepositoryPort,
} from '../../domain/ports/parameter.repository.port';

@Injectable()
export class PrismaParameterRepository implements ParameterRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  create(organizationId: string, dto: CreateParameter): Promise<Parameter> {
    return this.prisma.parameter.create({
      data: {
        parameterTypeId: dto.parameterTypeId,
        organizationId,
        code: dto.code,
        name: dto.name,
        description: dto.description,
        active: dto.active,
        attributes: dto.attributes as Prisma.InputJsonValue,
      },
    }) as unknown as Promise<Parameter>;
  }

  findAll(
    organizationId: string,
    parameterTypeId?: string,
  ): Promise<Parameter[]> {
    return this.prisma.parameter.findMany({
      where: {
        organizationId,
        deletedAt: null,
        ...(parameterTypeId ? { parameterTypeId } : {}),
      },
      orderBy: { createdAt: 'asc' },
    }) as unknown as Promise<Parameter[]>;
  }

  async findAllPage(
    organizationId: string,
    query: ParameterListQuery,
  ): Promise<ParameterPage> {
    const where: Prisma.ParameterWhereInput = {
      organizationId,
      deletedAt: null,
      parameterTypeId: query.parameterTypeId,
    };
    const [items, total] = await Promise.all([
      this.prisma.parameter.findMany({
        where,
        orderBy: { createdAt: 'asc' },
        take: query.limit,
        skip: query.offset ?? 0,
      }),
      this.prisma.parameter.count({ where }),
    ]);
    return { items: items as unknown as Parameter[], total };
  }

  findAllByTypeIds(
    organizationId: string,
    parameterTypeIds: string[],
  ): Promise<Parameter[]> {
    if (parameterTypeIds.length === 0) return Promise.resolve([]);
    return this.prisma.parameter.findMany({
      where: {
        organizationId,
        deletedAt: null,
        parameterTypeId: { in: parameterTypeIds },
      },
      orderBy: { createdAt: 'asc' },
    }) as unknown as Promise<Parameter[]>;
  }

  findById(id: string): Promise<Parameter | null> {
    return this.prisma.parameter.findUnique({
      where: { id, deletedAt: null },
    }) as unknown as Promise<Parameter | null>;
  }

  findByCode(
    organizationId: string,
    parameterTypeId: string,
    code: string,
  ): Promise<Parameter | null> {
    return this.prisma.parameter.findFirst({
      where: { organizationId, parameterTypeId, code, deletedAt: null },
    }) as unknown as Promise<Parameter | null>;
  }

  update(id: string, dto: UpdateParameter): Promise<Parameter> {
    return this.prisma.parameter.update({
      where: { id },
      data: {
        parameterTypeId: dto.parameterTypeId,
        code: dto.code,
        name: dto.name,
        description: dto.description,
        active: dto.active,
        attributes: dto.attributes as Prisma.InputJsonValue | undefined,
      },
    }) as unknown as Promise<Parameter>;
  }

  remove(id: string): Promise<Parameter> {
    return this.prisma.parameter.update({
      where: { id },
      data: { deletedAt: new Date() },
    }) as unknown as Promise<Parameter>;
  }
}
