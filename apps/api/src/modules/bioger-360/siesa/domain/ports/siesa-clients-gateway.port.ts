import type { SiesaClientPayload } from '../entities/siesa-client.entity';

export const SIESA_CLIENTS_GATEWAY = Symbol('SIESA_CLIENTS_GATEWAY');

export interface SiesaClientsGatewayPort {
  // Siesa's "EjecutarConsulta" endpoint returns the full result set for a
  // named query — there's no confirmed way to filter to a single client
  // server-side, so only a bulk pull is exposed here.
  pullClients(): Promise<SiesaClientPayload[]>;
}
