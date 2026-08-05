import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { CreateClient, UpdateClient } from '@repo/shared';
import {
  CLIENT_REPOSITORY,
  type ClientRepositoryPort,
} from '../domain/ports/client.repository.port';

@Injectable()
export class ClientsService {
  constructor(
    @Inject(CLIENT_REPOSITORY)
    private readonly clientRepository: ClientRepositoryPort,
  ) {}

  async create(organizationId: string, dto: CreateClient) {
    await this.assertUniqueCode(organizationId, dto.code);
    return this.clientRepository.create(organizationId, dto);
  }

  private async assertUniqueCode(
    organizationId: string,
    code: string,
    excludeId?: string,
  ) {
    const existing = await this.clientRepository.findByCode(
      organizationId,
      code,
    );
    if (existing && existing.id !== excludeId) {
      throw new ConflictException(
        `Ya existe un cliente con el código "${code}".`,
      );
    }
  }

  findAll(organizationId: string) {
    return this.clientRepository.findAll(organizationId);
  }

  private async findOwned(id: string, organizationId: string) {
    const client = await this.clientRepository.findById(id);

    if (!client || client.organizationId !== organizationId) {
      throw new NotFoundException('Client not found');
    }

    return client;
  }

  findOne(id: string, organizationId: string) {
    return this.findOwned(id, organizationId);
  }

  async update(id: string, organizationId: string, dto: UpdateClient) {
    await this.findOwned(id, organizationId);
    if (dto.code) {
      await this.assertUniqueCode(organizationId, dto.code, id);
    }
    return this.clientRepository.update(id, dto);
  }

  async remove(id: string, organizationId: string) {
    await this.findOwned(id, organizationId);
    return this.clientRepository.remove(id);
  }

  async setActive(id: string, organizationId: string, active: boolean) {
    await this.findOwned(id, organizationId);
    return this.clientRepository.update(id, { active });
  }
}
