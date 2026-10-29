import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { isHazardousWasteType, isOrdinaryWasteType } from '@repo/shared';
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

    const assignments = await this.prisma.clienteTarifaResiduo.findMany({
      where: {
        clientId,
        AND: [
          { OR: [{ validFrom: null }, { validFrom: { lte: date } }] },
          { OR: [{ validUntil: null }, { validUntil: { gte: date } }] },
        ],
        tarifaResiduo: {
          organizationId,
          status: 'ACTIVA',
          deletedAt: null,
          OR: [{ expiresAt: null }, { expiresAt: { gte: date } }],
        },
      },
      select: { tarifaResiduo: { select: { wasteTypeId: true } } },
    });
    const wasteTypeIds = [
      ...new Set(
        assignments.map((assignment) => assignment.tarifaResiduo.wasteTypeId),
      ),
    ];
    if (wasteTypeIds.length === 0) return [];

    return this.loadWasteTypes(
      { id: { in: wasteTypeIds }, organizationId },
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
  ): Prisma.TipoResiduoWhereInput {
    return {
      organizationId,
      active: true,
      deletedAt: null,
    };
  }

  private async loadWasteTypes(
    where: Prisma.TipoResiduoWhereInput,
    domiciliary: boolean,
  ): Promise<ClientWasteType[]> {
    const parameters = await this.prisma.tipoResiduo.findMany({
      where,
      select: {
        id: true,
        code: true,
        name: true,
        codigoRespel: true,
        peligroso: true,
        ordinario: true,
      },
      orderBy: { name: 'asc' },
    });
    return parameters
      .map((parameter) => ({
        id: parameter.id,
        code: parameter.code,
        name: parameter.name,
        hazardous: isHazardousWasteType(parameter),
        ordinary: isOrdinaryWasteType(parameter),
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
        ? this.prisma.tipoResiduo.findFirst({
            where: { id: wasteTypeId, organizationId },
            select: {
              name: true,
              codigoRespel: true,
              peligroso: true,
              ordinario: true,
            },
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
        isOrdinaryWasteType(wasteType),
    };
  }
}
