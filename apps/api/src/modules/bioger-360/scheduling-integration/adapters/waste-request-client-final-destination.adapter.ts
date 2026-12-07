import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../platform/prisma/prisma.service';
import type { ClientFinalDestinationPort } from '../../../route-scheduling/domain/ports/client-final-destination.port';

@Injectable()
export class WasteRequestClientFinalDestinationAdapter implements ClientFinalDestinationPort {
  constructor(private readonly prisma: PrismaService) {}

  async findClientFinalDestinationSiteIds(
    organizationId: string,
    clientIds: string[],
  ): Promise<Record<string, string[]>> {
    if (clientIds.length === 0) return {};

    const wasteRequests = await this.prisma.order.findMany({
      where: { organizationId, clientId: { in: clientIds }, deletedAt: null },
      orderBy: { submittedAt: 'desc' },
      select: {
        clientId: true,
        items: {
          orderBy: { id: 'asc' },
          select: { wasteProfile: { select: { disposalSiteId: true } } },
        },
      },
    });

    const result: Record<string, string[]> = {};
    for (const wasteRequest of wasteRequests) {
      if (!wasteRequest.clientId || result[wasteRequest.clientId]) continue;
      result[wasteRequest.clientId] = Array.from(
        new Set(
          wasteRequest.items
            .map((item) => item.wasteProfile?.disposalSiteId ?? null)
            .filter((id): id is string => id !== null),
        ),
      );
    }

    return result;
  }

  async findRequestDisposalSiteIds(
    organizationId: string,
    requestIds: string[],
  ): Promise<Record<string, string[]>> {
    if (requestIds.length === 0) return {};

    const wasteRequests = await this.prisma.order.findMany({
      where: { organizationId, id: { in: requestIds }, deletedAt: null },
      select: {
        id: true,
        items: {
          orderBy: { id: 'asc' },
          select: { wasteProfile: { select: { disposalSiteId: true } } },
        },
      },
    });

    const result: Record<string, string[]> = {};
    for (const wasteRequest of wasteRequests) {
      result[wasteRequest.id] = Array.from(
        new Set(
          wasteRequest.items
            .map((item) => item.wasteProfile?.disposalSiteId ?? null)
            .filter((id): id is string => id !== null),
        ),
      );
    }

    return result;
  }

  async findRequestWasteTypeDisposalSiteIds(
    organizationId: string,
    requestIds: string[],
  ): Promise<Record<string, Record<string, string>>> {
    if (requestIds.length === 0) return {};

    const wasteRequests = await this.prisma.order.findMany({
      where: { organizationId, id: { in: requestIds }, deletedAt: null },
      select: {
        id: true,
        items: {
          orderBy: { id: 'asc' },
          select: {
            wasteTypeId: true,
            wasteProfile: { select: { disposalSiteId: true } },
          },
        },
      },
    });

    const result: Record<string, Record<string, string>> = {};
    for (const wasteRequest of wasteRequests) {
      const byWasteType: Record<string, string> = {};
      for (const item of wasteRequest.items) {
        const disposalSiteId = item.wasteProfile?.disposalSiteId;
        if (disposalSiteId && !byWasteType[item.wasteTypeId]) {
          byWasteType[item.wasteTypeId] = disposalSiteId;
        }
      }
      result[wasteRequest.id] = byWasteType;
    }

    return result;
  }
}
