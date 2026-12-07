import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { CreateParameterType, UpdateParameterType } from '@repo/shared';
import { PrismaService } from '../../../../platform/prisma/prisma.service';
import { ParameterType } from '../../domain/entities/parameter-type.entity';
import { ParameterTypeRepositoryPort } from '../../domain/ports/parameter-type.repository.port';

const include = {
  attributeDefinitions: { orderBy: { displayOrder: 'asc' as const } },
};

@Injectable()
export class PrismaParameterTypeRepository implements ParameterTypeRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  create(
    organizationId: string,
    dto: CreateParameterType,
  ): Promise<ParameterType> {
    return this.prisma.parameterType.create({
      data: {
        code: dto.code,
        name: dto.name,
        description: dto.description,
        organizationId,
        isSystem: false,
        attributeDefinitions: {
          create: dto.attributeDefinitions.map((attr) => ({
            name: attr.name,
            label: attr.label,
            type: attr.type,
            required: attr.required,
            displayOrder: attr.displayOrder,
            options: attr.options as Prisma.InputJsonValue | undefined,
          })),
        },
      },
      include,
    }) as unknown as Promise<ParameterType>;
  }

  findAll(organizationId: string): Promise<ParameterType[]> {
    return this.prisma.parameterType.findMany({
      where: {
        deletedAt: null,
        OR: [{ organizationId: null }, { organizationId }],
      },
      include,
      orderBy: { createdAt: 'asc' },
    }) as unknown as Promise<ParameterType[]>;
  }

  findById(id: string): Promise<ParameterType | null> {
    return this.prisma.parameterType.findUnique({
      where: { id, deletedAt: null },
      include,
    }) as unknown as Promise<ParameterType | null>;
  }

  findByCode(
    organizationId: string,
    code: string,
  ): Promise<ParameterType | null> {
    return this.prisma.parameterType.findFirst({
      where: {
        code,
        deletedAt: null,
        OR: [{ organizationId: null }, { organizationId }],
      },
      include,
    }) as unknown as Promise<ParameterType | null>;
  }

  update(id: string, dto: UpdateParameterType): Promise<ParameterType> {
    return this.prisma.$transaction(async (tx) => {
      if (dto.attributeDefinitions) {
        await tx.parameterTypeAttribute.deleteMany({
          where: { parameterTypeId: id },
        });
      }

      return tx.parameterType.update({
        where: { id },
        data: {
          code: dto.code,
          name: dto.name,
          description: dto.description,
          ...(dto.attributeDefinitions
            ? {
                attributeDefinitions: {
                  create: dto.attributeDefinitions.map((attr) => ({
                    name: attr.name,
                    label: attr.label,
                    type: attr.type,
                    required: attr.required,
                    displayOrder: attr.displayOrder,
                    options: attr.options as Prisma.InputJsonValue | undefined,
                  })),
                },
              }
            : {}),
        },
        include,
      });
    }) as unknown as Promise<ParameterType>;
  }

  remove(id: string): Promise<ParameterType> {
    return this.prisma.parameterType.update({
      where: { id },
      data: { deletedAt: new Date() },
      include,
    }) as unknown as Promise<ParameterType>;
  }
}
