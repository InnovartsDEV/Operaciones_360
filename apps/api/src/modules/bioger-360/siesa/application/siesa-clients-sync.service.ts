import { Inject, Injectable } from '@nestjs/common';
import {
  createClientSchema,
  normalizeDocumentNumber,
  type CreateClient,
  type UpdateClient,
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

// Fields shared by both the create and update path — kept separate from
// cartera (creditStatus/daysDelinquent), which is only ever included when
// Siesa actually reports it (see resolveCartera). Otherwise an update would
// silently overwrite cartera comercial had set by hand with the create
// schema's defaults ('AL_DIA'/0) on every sync run.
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
  creditStatus?: string;
  daysDelinquent?: number;
};

// Update path can't validate through createClientSchema.partial(): zod still
// applies .default() on missing keys even once a field is made optional, so
// a plain partial would resurrect creditStatus:'AL_DIA'/daysDelinquent:0 on
// every sync. Omitting the two cartera fields here sidesteps that — they're
// merged back onto the dto manually only when resolveCartera found them.
const updateClientCoreFieldsSchema = createClientSchema
  .omit({ creditStatus: true, daysDelinquent: true })
  .partial();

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
    const { creditStatus, daysDelinquent, ...coreFields } =
      this.toClientFields(payload);
    const existing = await this.clientRepository.findByCode(
      organizationId,
      coreFields.code,
    );
    if (existing) {
      const dto: UpdateClient = {
        ...updateClientCoreFieldsSchema.parse(coreFields),
        ...(creditStatus !== undefined ? { creditStatus } : {}),
        ...(daysDelinquent !== undefined ? { daysDelinquent } : {}),
      };
      return this.clientRepository.update(existing.id, dto);
    }
    const dto: CreateClient = createClientSchema.parse({
      ...coreFields,
      creditStatus,
      daysDelinquent,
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
      ...this.resolveCartera(payload),
    };
  }

  private resolveNit(payload: SiesaClientPayload): string {
    const field = this.siesaConfig.clientNitField;
    if (!field) return '';
    const value = payload[field];
    return typeof value === 'string' ? value : '';
  }

  // RN-06: only overrides cartera when Siesa's payload actually carries it
  // (configured via SIESA_CLIENT_FIELD_CREDIT_STATUS/_DAYS_DELINQUENT, same
  // opt-in pattern as clientNitField) — otherwise cartera comercial set by
  // hand on the local Client row must survive every sync.
  private resolveCartera(
    payload: SiesaClientPayload,
  ): Partial<Pick<CreateClient, 'creditStatus' | 'daysDelinquent'>> {
    const result: Partial<
      Pick<CreateClient, 'creditStatus' | 'daysDelinquent'>
    > = {};

    const statusField = this.siesaConfig.clientCreditStatusField;
    if (statusField) {
      const value = payload[statusField];
      if (typeof value === 'string' && value.trim()) {
        result.creditStatus = value.trim();
      }
    }

    const delinquentField = this.siesaConfig.clientDaysDelinquentField;
    if (delinquentField) {
      const value = payload[delinquentField];
      const parsed =
        typeof value === 'number'
          ? value
          : typeof value === 'string'
            ? Number(value)
            : NaN;
      if (Number.isFinite(parsed)) {
        result.daysDelinquent = parsed;
      }
    }

    return result;
  }
}
