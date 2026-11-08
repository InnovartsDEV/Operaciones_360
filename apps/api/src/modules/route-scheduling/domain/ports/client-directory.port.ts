export const CLIENT_DIRECTORY_PORT = Symbol('CLIENT_DIRECTORY_PORT');

/**
 * Minimal read access to the host app's client directory, used to label
 * route stops/services by client name.
 */
export interface ClientDirectoryPort {
  findClientName(clientId: string): Promise<string | null>;
  /** Carga por lotes, para evitar N+1 al etiquetar servicios. */
  findClientNames(clientIds: string[]): Promise<Record<string, string>>;
  findOrganizationClients(
    organizationId: string,
    clientIds: string[],
  ): Promise<Record<string, DirectoryClient>>;
  /** Ids de clientes cuyo nombre coincide con el término buscado. */
  findClientIdsBySearch(
    organizationId: string,
    term: string,
  ): Promise<string[]>;
}

export type DirectoryClient = {
  id: string;
  name: string;
  documentNumber: string | null;
  address?: string | null;
};
