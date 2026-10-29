import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import type {
  ClientContractCoveragePort,
  ContractWindow,
} from '../../../route-scheduling/domain/ports/client-contract-coverage.port';

const CONTRACT_STATUSES = ['PROGRAMADA', 'EN_EJECUCION', 'CERRADA'] as const;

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
    const rows = await this.prisma.wasteRequest.findMany({
      where: {
        organizationId,
        clientId: { in: ids },
        deletedAt: null,
        status: { in: [...CONTRACT_STATUSES] },
        contractStartDate: { not: null },
        contractEndDate: { not: null },
      },
      select: {
        clientId: true,
        contractStartDate: true,
        contractEndDate: true,
      },
    });
    for (const row of rows) {
      if (!row.contractStartDate || !row.contractEndDate) continue;
      const list = windows.get(row.clientId) ?? [];
      list.push({
        start: row.contractStartDate.toISOString().slice(0, 10),
        end: row.contractEndDate.toISOString().slice(0, 10),
      });
      windows.set(row.clientId, list);
    }
    return windows;
  }
}
