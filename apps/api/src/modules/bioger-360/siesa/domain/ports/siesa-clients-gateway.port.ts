import type { SiesaClientPayload } from '../entities/siesa-client.entity';

export const SIESA_CLIENTS_GATEWAY = Symbol('SIESA_CLIENTS_GATEWAY');

export interface SiesaClientsGatewayPort {
  pullClients(organizationId: string): Promise<SiesaClientPayload[]>;
}
