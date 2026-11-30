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
    const items = await this.prisma.orderLine.findMany({
      where: {
        wasteRequestId: externalRequestId,
        wasteRequest: { organizationId, deletedAt: null },
      },
      include: {
        wasteProfile: { select: { treatment: { select: { name: true } } } },
      },
      orderBy: { createdAt: 'asc' },
    });
    if (items.length === 0) return [];
    const unitIds = [
      ...new Set(
        items
          .map((item) => item.measurementUnitId)
          .filter((id) => UUID_PATTERN.test(id)),
      ),
    ];
    const wasteTypeIds = [...new Set(items.map((item) => item.wasteTypeId))];
    const [units, wasteTypes] = await Promise.all([
      this.prisma.parameter.findMany({
        where: { organizationId, id: { in: unitIds } },
        select: { id: true, name: true },
      }),
      this.prisma.itemType.findMany({
        where: { organizationId, id: { in: wasteTypeIds } },
        select: { id: true, name: true },
      }),
    ]);
    const unitNameById = new Map(units.map((unit) => [unit.id, unit.name]));
    const wasteTypeNameById = new Map(
      wasteTypes.map((wasteType) => [wasteType.id, wasteType.name]),
    );
    return items.map((item) => ({
      wasteTypeName: wasteTypeNameById.get(item.wasteTypeId) ?? null,
      quantity: item.approximateQuantity.toNumber(),
      unitName: unitNameById.get(item.measurementUnitId) ?? null,
      treatmentName: item.wasteProfile?.treatment?.name ?? null,
    }));
  }
}
