import { Injectable } from '@nestjs/common';
import {
  ORDER_PICKUP_SELECT,
  orderPickupFields,
} from '../../../../lib/order-pickup';
import { PrismaService } from '../../../platform/prisma/prisma.service';
import type {
  ClientRecurringReference,
  RecurringDemandPort,
} from '../../../route-scheduling/domain/ports/recurring-demand.port';

@Injectable()
export class WasteRequestRecurringDemandAdapter implements RecurringDemandPort {
  constructor(private readonly prisma: PrismaService) {}

  async findClientRecurringReference(
    organizationId: string,
    clientId: string,
  ): Promise<ClientRecurringReference | null> {
    const references = await this.findClientRecurringReferences(
      organizationId,
      [clientId],
    );
    return references[clientId] ?? null;
  }

  async findClientRecurringReferences(
    organizationId: string,
    clientIds: string[],
  ): Promise<Record<string, ClientRecurringReference>> {
    const ids = [...new Set(clientIds)];
    if (ids.length === 0) return {};

    const [clients, orders] = await Promise.all([
      this.prisma.client.findMany({
        where: { id: { in: ids }, organizationId, deletedAt: null },
        select: { id: true, address: true },
      }),
      this.prisma.order.findMany({
        where: { organizationId, clientId: { in: ids }, deletedAt: null },
        distinct: ['clientId'],
        orderBy: [{ clientId: 'asc' }, { submittedAt: 'desc' }],
        select: {
          clientId: true,
          stops: ORDER_PICKUP_SELECT,
        },
      }),
    ]);

    const wasteRequests = orders.map(({ clientId, stops }) => ({
      clientId,
      ...orderPickupFields(stops),
    }));
    const frequencyIds = [
      ...new Set(
        wasteRequests
          .map((request) => request.pickupFrequencyId)
          .filter((id): id is string => id !== null),
      ),
    ];
    const parameters =
      frequencyIds.length > 0
        ? await this.prisma.parameter.findMany({
            where: { id: { in: frequencyIds } },
            select: { id: true, name: true },
          })
        : [];
    const frequencyNameById = new Map(
      parameters.map((parameter) => [parameter.id, parameter.name]),
    );
    const requestByClientId = new Map(
      wasteRequests.map((request) => [request.clientId, request]),
    );

    const result: Record<string, ClientRecurringReference> = {};
    for (const client of clients) {
      const request = requestByClientId.get(client.id);
      result[client.id] = request
        ? {
            weekdays: request.pickupWeekdays,
            startDate: request.pickupStartDate
              ? request.pickupStartDate.toISOString().slice(0, 10)
              : null,
            frequencyLabel: request.pickupFrequencyId
              ? (frequencyNameById.get(request.pickupFrequencyId) ?? null)
              : null,
            address: request.pickupAddress,
            lat: request.pickupLat,
            lng: request.pickupLng,
            clientAddress: client.address,
          }
        : {
            weekdays: [],
            startDate: null,
            frequencyLabel: null,
            address: null,
            lat: null,
            lng: null,
            clientAddress: client.address,
          };
    }
    return result;
  }
}
