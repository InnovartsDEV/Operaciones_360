import { Inject, Injectable } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import {
  CLIENT_REPOSITORY,
  type ClientRepositoryPort,
} from '../../clients/domain/ports/client.repository.port';
import type {
  ClientDirectoryPort,
  DirectoryClient,
} from '../../../route-scheduling/domain/ports/client-directory.port';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class ClientDirectoryAdapter implements ClientDirectoryPort {
  constructor(
    @Inject(CLIENT_REPOSITORY)
    private readonly clientRepository: ClientRepositoryPort,
    private readonly prisma: PrismaService,
  ) {}

  async findClientName(clientId: string): Promise<string | null> {
    const client = await this.clientRepository.findById(clientId);
    return client?.name ?? null;
  }

  findClientNames(clientIds: string[]): Promise<Record<string, string>> {
    return this.clientRepository.findNamesByIds(clientIds);
  }

  async findOrganizationClients(
    organizationId: string,
    clientIds: string[],
  ): Promise<Record<string, DirectoryClient>> {
    const ids = [...new Set(clientIds)].filter((id) => UUID_PATTERN.test(id));
    if (ids.length === 0) return {};
    const rows = await this.prisma.client.findMany({
      where: { organizationId, id: { in: ids }, deletedAt: null },
      select: { id: true, name: true, documentNumber: true },
    });
    return Object.fromEntries(
      rows.map((row) => [
        row.id,
        { id: row.id, name: row.name, documentNumber: row.documentNumber },
      ]),
    );
  }
}
