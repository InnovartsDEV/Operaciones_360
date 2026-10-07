export const CLIENT_WASTE_TYPES_PORT = Symbol('CLIENT_WASTE_TYPES_PORT');

export type ClientWasteType = {
  id: string;
  name: string;
};

export interface ClientWasteTypesPort {
  findAllowedWasteTypes(
    organizationId: string,
    clientId: string,
    serviceDate: string,
  ): Promise<ClientWasteType[]>;
}
