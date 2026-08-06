import { Inject, Injectable } from '@nestjs/common';
import {
  createClientSchema,
  normalizeDocumentNumber,
  type CreateClient,
} from '@repo/shared';
import {
  CLIENT_REPOSITORY,
  type ClientRepositoryPort,
} from '../../clients/domain/ports/client.repository.port';
import type { Client } from '../../clients/domain/entities/client.entity';
import type { SiesaClientPayload } from '../domain/entities/siesa-client.entity';
import {
  SIESA_CLIENTS_GATEWAY,
  type SiesaClientsGatewayPort,
} from '../domain/ports/siesa-clients-gateway.port';
import { SiesaConfigService } from '../infrastructure/http/siesa-config.service';

@Injectable()
export class SiesaClientsSyncService {
  constructor(
    @Inject(SIESA_CLIENTS_GATEWAY)
    private readonly siesaClientsGateway: SiesaClientsGatewayPort,
    @Inject(CLIENT_REPOSITORY)
    private readonly clientRepository: ClientRepositoryPort,
    private readonly siesaConfig: SiesaConfigService,
  ) {}

  async pullClients(organizationId: string): Promise<Client[]> {
    const payloads = await this.siesaClientsGateway.pullClients();
    const clients: Client[] = [];
    for (const payload of payloads) {
      clients.push(await this.upsertFromSiesa(organizationId, payload));
    }
    return clients;
  }

  private async upsertFromSiesa(
    organizationId: string,
    payload: SiesaClientPayload,
  ): Promise<Client> {
    const dto = this.toCreateClient(payload);
    const existing = await this.clientRepository.findByCode(
      organizationId,
      dto.code,
    );
    if (existing) {
      return this.clientRepository.update(existing.id, dto);
    }
    return this.clientRepository.create(organizationId, dto);
  }

  private toCreateClient(payload: SiesaClientPayload): CreateClient {
    const nitRaw = this.resolveNit(payload);
    const document = nitRaw || payload.id;
    return createClientSchema.parse({
      code: payload.id,
      name: payload.cliente,
      document,
      documentNumber: normalizeDocumentNumber(document) || null,
      isActive: true,
      economicActivity: payload.ActividadEconomica?.trim() ?? '',
      admissionDate: payload.FechaIngreso ?? '',
      contact: payload.contacto ?? '',
      phone: payload.telefono || null,
      email: payload.email || null,
      address: payload.direccion || null,
      city: payload.ciudad ?? '',
      deparment: payload.departamento ?? '',
      country: payload.pais ?? '',
    });
  }

  private resolveNit(payload: SiesaClientPayload): string {
    const field = this.siesaConfig.clientNitField;
    if (!field) return '';
    const value = payload[field];
    return typeof value === 'string' ? value : '';
  }
}
