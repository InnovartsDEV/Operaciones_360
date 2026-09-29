import { Injectable } from '@nestjs/common';
import type { ScheduleExpectedWaste } from '@repo/shared';
import { PrismaService } from '../../../prisma/prisma.service';
import type { ServiceWasteDetailPort } from '../../../route-scheduling/domain/ports/service-waste-detail.port';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class WasteRequestWasteDetailAdapter implements ServiceWasteDetailPort {
  constructor(private readonly prisma: PrismaService) {}

  async findExpectedWaste(
    organizationId: string,
    externalRequestId: string,
  ): Promise<ScheduleExpectedWaste[]> {
    if (!UUID_PATTERN.test(externalRequestId)) return [];
    const items = await this.prisma.wasteRequestItem.findMany({
      where: {
        wasteRequestId: externalRequestId,
        wasteRequest: { organizationId, deletedAt: null },
      },
      include: { treatment: { select: { name: true } } },
      orderBy: { createdAt: 'asc' },
    });
    if (items.length === 0) return [];
    const parameterIds = [
      ...new Set(
        items
          .flatMap((item) => [item.wasteTypeId, item.measurementUnitId])
          .filter((id) => UUID_PATTERN.test(id)),
      ),
    ];
    const parameters = await this.prisma.parameter.findMany({
      where: { organizationId, id: { in: parameterIds } },
      select: { id: true, name: true },
    });
    const nameById = new Map(
      parameters.map((parameter) => [parameter.id, parameter.name]),
    );
    return items.map((item) => ({
      wasteTypeName: nameById.get(item.wasteTypeId) ?? null,
      quantity: item.approximateQuantity.toNumber(),
      unitName: nameById.get(item.measurementUnitId) ?? null,
      treatmentName: item.treatment?.name ?? null,
    }));
  }
}
