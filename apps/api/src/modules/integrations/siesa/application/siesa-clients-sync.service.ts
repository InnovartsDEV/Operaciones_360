import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  createClientSchema,
  normalizeDocumentNumber,
  type CreateClient,
  type UpdateClient,
} from '@repo/shared';
import { PrismaService } from '../../../platform/prisma/prisma.service';
import {
  CLIENT_REPOSITORY,
  type ClientRepositoryPort,
} from '../../../tms/clients/domain/ports/client.repository.port';
import type { Client } from '../../../tms/clients/domain/entities/client.entity';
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
} from '../../../pom/waste-requests/domain/ports/waste-request-revalidation.port';

type SiesaClientFields = {
  code: string;
  name: string;
  document: string;
  documentNumber: string | null;
  economicActivity: string;
  admissionDate: string;
  contact: string;
  phone: string | null;
  billingEmail: string | null;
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
    await this.siesaSyncHealth.assertEnabled(organizationId);
    let payloads: SiesaClientPayload[];
    let nitField: string | undefined;
    try {
      nitField = (await this.siesaConfig.forOrganization(organizationId))
        .clientNitField;
      payloads = await this.siesaClientsGateway.pullClients(organizationId);
    } catch (error) {
      await this.siesaSyncHealth.recordFailure(
        organizationId,
        error instanceof Error
          ? error.message
          : 'Error desconocido al consultar Siesa',
      );
      throw error;
    }
    await this.siesaSyncHealth.recordSuccess(organizationId);
    const clients: Client[] = [];
    for (const payload of payloads) {
      try {
        const { client } = await this.upsertFromSiesa(
          organizationId,
          payload,
          nitField,
        );
        clients.push(client);
      } catch (error) {
        this.logger.warn(
          `No se pudo sincronizar el cliente Siesa id=${payload.id} (${payload.cliente}): ${
            error instanceof Error ? error.message : 'error desconocido'
          }`,
        );
      }
    }
    await this.revalidateBlockedNewClientRequests(
      organizationId,
      clients.map((client) => client.id),
    );
    return clients;
  }

  private async revalidateBlockedNewClientRequests(
    organizationId: string,
    clientIds: string[],
  ): Promise<void> {
    if (clientIds.length === 0) return;

    const blockedRequests = await this.prisma.order.findMany({
      where: {
        organizationId,
        workflowState: {
          outgoing: { some: { action: 'ERP_CLIENT_CREATED' } },
        },
        clientId: { in: clientIds },
        deletedAt: null,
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
    nitField: string | undefined,
  ): Promise<{ client: Client; newlyVerified: boolean }> {
    const coreFields = this.toClientFields(payload, nitField);
    const existing =
      (await this.clientRepository.findByCode(
        organizationId,
        coreFields.code,
      )) ?? (await this.findUnverifiedByDocument(organizationId, coreFields));
    if (existing) {
      const dto: UpdateClient = updateClientCoreFieldsSchema.parse(coreFields);
      const client = await this.clientRepository.update(existing.id, dto, {
        siesaVerified: true,
      });
      return { client, newlyVerified: !existing.siesaVerified };
    }
    const dto: CreateClient = createClientSchema.parse({
      ...coreFields,
      isActive: true,
    });
    const client = await this.clientRepository.create(organizationId, dto, {
      siesaVerified: true,
    });
    return { client, newlyVerified: false };
  }

  private async findUnverifiedByDocument(
    organizationId: string,
    fields: SiesaClientFields,
  ): Promise<Client | null> {
    if (!fields.documentNumber) return null;
    const candidate = await this.clientRepository.findByDocumentNumber(
      organizationId,
      fields.documentNumber,
    );
    return candidate && !candidate.siesaVerified ? candidate : null;
  }

  private toClientFields(
    payload: SiesaClientPayload,
    nitField: string | undefined,
  ): SiesaClientFields {
    const nitRaw = this.resolveNit(payload, nitField);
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
      billingEmail: payload.email?.trim() || null,
      address: payload.direccion || null,
      city: payload.ciudad ?? '',
      deparment: payload.departamento ?? '',
      country: payload.pais ?? '',
    };
  }

  private resolveNit(
    payload: SiesaClientPayload,
    field: string | undefined,
  ): string {
    if (!field) return '';
    const value = payload[field];
    return typeof value === 'string' ? value : '';
  }
}
