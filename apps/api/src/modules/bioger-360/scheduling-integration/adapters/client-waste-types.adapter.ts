import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import type {
  ClientWasteType,
  ClientWasteTypesPort,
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
      select: { id: true },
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
          wasteTypeId: { not: null },
          OR: [{ expiresAt: null }, { expiresAt: { gte: date } }],
        },
      },
      select: { tariff: { select: { wasteTypeId: true } } },
    });
    const wasteTypeIds = [
      ...new Set(
        assignments
          .map((assignment) => assignment.tariff.wasteTypeId)
          .filter((id): id is string => id !== null),
      ),
    ];
    if (wasteTypeIds.length === 0) return [];

    const parameters = await this.prisma.parameter.findMany({
      where: { id: { in: wasteTypeIds }, organizationId },
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
    });
    return parameters.map((parameter) => ({
      id: parameter.id,
      name: parameter.name,
    }));
  }
}
