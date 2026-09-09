import { Inject, Injectable } from '@nestjs/common';
import {
  CLIENT_REPOSITORY,
  type ClientRepositoryPort,
} from '../../clients/domain/ports/client.repository.port';
import type { ClientDirectoryPort } from '../../../route-scheduling/domain/ports/client-directory.port';

@Injectable()
export class ClientDirectoryAdapter implements ClientDirectoryPort {
  constructor(
    @Inject(CLIENT_REPOSITORY)
    private readonly clientRepository: ClientRepositoryPort,
  ) {}

  async findClientName(clientId: string): Promise<string | null> {
    const client = await this.clientRepository.findById(clientId);
    return client?.name ?? null;
  }

  findClientNames(clientIds: string[]): Promise<Record<string, string>> {
    return this.clientRepository.findNamesByIds(clientIds);
  }
}
