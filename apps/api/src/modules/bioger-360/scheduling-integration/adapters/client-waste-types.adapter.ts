import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import {
  WASTE_REQUEST_CATALOG_CODES,
  isHazardousWasteType,
  isOrdinaryWasteType,
} from '@repo/shared';
import { PrismaService } from '../../../prisma/prisma.service';
import type {
  ClientWasteType,
  ClientWasteTypesPort,
  WasteTypeRejection,
} from '../../../route-scheduling/domain/ports/client-waste-types.port';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class ClientWasteTypesAdapter implements ClientWasteTypesPort {
  constructor(private readonly prisma: PrismaService) {}

  async findAllowedWasteTypes(
    organizationId: string,
    clientId: string,
    serviceDate: string,
  ): Promise<ClientWasteType[]> {
    if (!UUID_PATTERN.test(clientId)) return [];
    const date = new Date(`${serviceDate}T00:00:00.000Z`);

    const client = await this.prisma.client.findFirst({
      where: { id: clientId, organizationId },
      select: { id: true, domiciliary: true },
    });
    if (!client) return [];

    const assignments = await this.prisma.clientTariff.findMany({
      where: {
        clientId,
        AND: [
          { OR: [{ validFrom: null }, { validFrom: { lte: date } }] },
          { OR: [{ validUntil: null }, { validUntil: { gte: date } }] },
        ],
        tariff: {
          organizationId,
          status: 'ACTIVA',
          deletedAt: null,
          OR: [{ expiresAt: null }, { expiresAt: { gte: date } }],
        },
      },
      select: { tariff: { select: { wasteTypeId: true } } },
    });
    const coversAllWasteTypes = assignments.some(
      (assignment) => assignment.tariff.wasteTypeId === null,
    );
    const wasteTypeIds = [
      ...new Set(
        assignments
          .map((assignment) => assignment.tariff.wasteTypeId)
          .filter((id): id is string => id !== null),
      ),
    ];
    if (!coversAllWasteTypes && wasteTypeIds.length === 0) return [];

    return this.loadWasteTypes(
      coversAllWasteTypes
        ? this.activeCatalogWhere(organizationId)
        : { id: { in: wasteTypeIds }, organizationId },
      client.domiciliary,
    );
  }

  async findCatalogWasteTypes(
    organizationId: string,
    clientId: string,
  ): Promise<ClientWasteType[]> {
    if (!UUID_PATTERN.test(clientId)) return [];
    const client = await this.prisma.client.findFirst({
      where: { id: clientId, organizationId },
      select: { domiciliary: true },
    });
    if (!client) return [];
    return this.loadWasteTypes(
      this.activeCatalogWhere(organizationId),
      client.domiciliary,
    );
  }

  private activeCatalogWhere(
    organizationId: string,
  ): Prisma.ParameterWhereInput {
    return {
      organizationId,
      active: true,
      deletedAt: null,
      parameterType: { code: WASTE_REQUEST_CATALOG_CODES.wasteType },
    };
  }

  private async loadWasteTypes(
    where: Prisma.ParameterWhereInput,
    domiciliary: boolean,
  ): Promise<ClientWasteType[]> {
    const parameters = await this.prisma.parameter.findMany({
      where,
      select: { id: true, code: true, name: true, attributes: true },
      orderBy: { name: 'asc' },
    });
    return parameters
      .map((parameter) => ({
        id: parameter.id,
        code: parameter.code,
        name: parameter.name,
        hazardous: isHazardousWasteType(parameter.attributes),
        ordinary: isOrdinaryWasteType(parameter.attributes),
      }))
      .filter((wasteType) => domiciliary || !wasteType.ordinary);
  }

  async describeRejection(
    organizationId: string,
    clientId: string,
    wasteTypeId: string,
  ): Promise<WasteTypeRejection> {
    const [client, wasteType] = await Promise.all([
      UUID_PATTERN.test(clientId)
        ? this.prisma.client.findFirst({
            where: { id: clientId, organizationId },
            select: { name: true, domiciliary: true },
          })
        : null,
      UUID_PATTERN.test(wasteTypeId)
        ? this.prisma.parameter.findFirst({
            where: { id: wasteTypeId, organizationId },
            select: { name: true, attributes: true },
          })
        : null,
    ]);
    return {
      clientName: client?.name ?? 'seleccionado',
      wasteTypeName: wasteType?.name ?? 'seleccionado',
      blockedAsOrdinary:
        !!client &&
        !client.domiciliary &&
        !!wasteType &&
        isOrdinaryWasteType(wasteType.attributes),
    };
  }
}
