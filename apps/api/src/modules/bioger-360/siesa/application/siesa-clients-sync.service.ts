import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  createClientSchema,
  normalizeDocumentNumber,
  type CreateClient,
  type UpdateClient,
} from '@repo/shared';
import { PrismaService } from '../../../prisma/prisma.service';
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
import { SiesaSyncHealthService } from './siesa-sync-health.service';
import {
  WASTE_REQUEST_REVALIDATION_PORT,
  type WasteRequestRevalidationPort,
} from '../../waste-requests/domain/ports/waste-request-revalidation.port';

type SiesaClientFields = {
  code: string;
  name: string;
  document: string;
  documentNumber: string | null;
  economicActivity: string;
  admissionDate: string;
  contact: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  city: string;
  deparment: string;
  country: string;
};

const updateClientCoreFieldsSchema = createClientSchema
  .omit({ creditStatus: true, daysDelinquent: true })
  .partial();

@Injectable()
export class SiesaClientsSyncService {
  private readonly logger = new Logger('App - SiesaClientsSync');

  constructor(
    @Inject(SIESA_CLIENTS_GATEWAY)
    private readonly siesaClientsGateway: SiesaClientsGatewayPort,
    @Inject(CLIENT_REPOSITORY)
    private readonly clientRepository: ClientRepositoryPort,
    private readonly siesaConfig: SiesaConfigService,
    private readonly siesaSyncHealth: SiesaSyncHealthService,
    private readonly prisma: PrismaService,
    @Inject(WASTE_REQUEST_REVALIDATION_PORT)
    private readonly wasteRequestRevalidation: WasteRequestRevalidationPort,
  ) {}

  async pullClients(organizationId: string): Promise<Client[]> {
    let payloads: SiesaClientPayload[];
    try {
      payloads = await this.siesaClientsGateway.pullClients();
    } catch (error) {
      await this.siesaSyncHealth.recordFailure(
        error instanceof Error
          ? error.message
          : 'Error desconocido al consultar Siesa',
      );
      throw error;
    }
    await this.siesaSyncHealth.recordSuccess();
    const clients: Client[] = [];
    for (const payload of payloads) {
      try {
        clients.push(await this.upsertFromSiesa(organizationId, payload));
      } catch (error) {
        this.logger.warn(
          `No se pudo sincronizar el cliente Siesa id=${payload.id} (${payload.cliente}): ${
            error instanceof Error ? error.message : 'error desconocido'
          }`,
        );
      }
    }
    await this.revalidateBlockedNewClientRequests(organizationId, clients);
    return clients;
  }

  private async revalidateBlockedNewClientRequests(
    organizationId: string,
    syncedClients: Client[],
  ): Promise<void> {
    const documentNumbers = syncedClients
      .map((client) => client.documentNumber)
      .filter((documentNumber): documentNumber is string => !!documentNumber);
    if (documentNumbers.length === 0) return;

    const blockedRequests = await this.prisma.wasteRequest.findMany({
      where: {
        organizationId,
        status: 'BLOQUEADA',
        clientId: null,
        deletedAt: null,
        requesterDocumentNumber: { in: documentNumbers },
      },
      select: { id: true },
    });

    for (const wasteRequest of blockedRequests) {
      try {
        await this.wasteRequestRevalidation.revalidateClient(
          wasteRequest.id,
          organizationId,
          null,
          'siesa-sync',
        );
      } catch (error) {
        this.logger.warn(
          `No se pudo revalidar la solicitud ${wasteRequest.id} tras sincronizar clientes de Siesa: ${
            error instanceof Error ? error.message : 'error desconocido'
          }`,
        );
      }
    }
  }

  private async upsertFromSiesa(
    organizationId: string,
    payload: SiesaClientPayload,
  ): Promise<Client> {
    const coreFields = this.toClientFields(payload);
    const existing = await this.clientRepository.findByCode(
      organizationId,
      coreFields.code,
    );
    if (existing) {
      const dto: UpdateClient = updateClientCoreFieldsSchema.parse(coreFields);
      return this.clientRepository.update(existing.id, dto);
    }
    const dto: CreateClient = createClientSchema.parse({
      ...coreFields,
      isActive: true,
    });
    return this.clientRepository.create(organizationId, dto);
  }

  private toClientFields(payload: SiesaClientPayload): SiesaClientFields {
    const nitRaw = this.resolveNit(payload);
    const document = nitRaw || payload.id;
    return {
      code: payload.id,
      name: payload.cliente,
      document,
      documentNumber: normalizeDocumentNumber(document) || null,
      economicActivity: payload.ActividadEconomica?.trim() ?? '',
      admissionDate: payload.FechaIngreso ?? '',
      contact: payload.contacto ?? '',
      phone: payload.telefono || null,
      email: payload.email || null,
      address: payload.direccion || null,
      city: payload.ciudad ?? '',
      deparment: payload.departamento ?? '',
      country: payload.pais ?? '',
    };
  }

  private resolveNit(payload: SiesaClientPayload): string {
    const field = this.siesaConfig.clientNitField;
    if (!field) return '';
    const value = payload[field];
    return typeof value === 'string' ? value : '';
  }
}
