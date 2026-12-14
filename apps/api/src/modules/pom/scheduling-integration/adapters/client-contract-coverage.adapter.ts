import { Injectable } from '@nestjs/common';
import { ORDER_CONTRACTED_CATEGORIES } from '@repo/shared';
import { PrismaService } from '../../../platform/prisma/prisma.service';
import type {
  ClientContractCoveragePort,
  ContractWindow,
} from '../../../tms/domain/ports/client-contract-coverage.port';

@Injectable()
export class ClientContractCoverageAdapter implements ClientContractCoveragePort {
  constructor(private readonly prisma: PrismaService) {}

  async findContractWindows(
    organizationId: string,
    clientIds: string[],
  ): Promise<Map<string, ContractWindow[]>> {
    const windows = new Map<string, ContractWindow[]>();
    const ids = [...new Set(clientIds)];
    if (ids.length === 0) return windows;
    const rows = await this.prisma.order.findMany({
      where: {
        organizationId,
        clientId: { in: ids },
        deletedAt: null,
        workflowState: {
          category: { in: [...ORDER_CONTRACTED_CATEGORIES] },
        },
        contract: {
          is: {
            contractStartDate: { not: null },
            contractEndDate: { not: null },
          },
        },
      },
      select: {
        clientId: true,
        contract: {
          select: { contractStartDate: true, contractEndDate: true },
        },
      },
    });
    for (const row of rows) {
      const start = row.contract?.contractStartDate;
      const end = row.contract?.contractEndDate;
      if (!start || !end) continue;
      const list = windows.get(row.clientId) ?? [];
      list.push({
        start: start.toISOString().slice(0, 10),
        end: end.toISOString().slice(0, 10),
      });
      windows.set(row.clientId, list);
    }
    return windows;
  }
}
