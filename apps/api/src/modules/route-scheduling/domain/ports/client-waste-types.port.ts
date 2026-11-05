export const CLIENT_WASTE_TYPES_PORT = Symbol('CLIENT_WASTE_TYPES_PORT');

export type ClientWasteType = {
  id: string;
  code: string;
  name: string;
  hazardous: boolean;
  ordinary: boolean;
  disposalSiteIds: string[];
};

export type ClientWasteTypeOptionsQuery = {
  search?: string;
  ids?: string[];
  offset: number;
  limit: number;
};

export type ClientWasteTypeOptionsPage = {
  source: 'TARIFA' | 'CATALOGO';
  items: ClientWasteType[];
  total: number;
  defaultIds: string[];
};

export type WasteTypeRejection = {
  clientName: string;
  wasteTypeName: string;
  blockedAsOrdinary: boolean;
};

export interface ClientWasteTypesPort {
  findAllowedWasteTypes(
    organizationId: string,
    clientId: string,
    serviceDate: string,
  ): Promise<ClientWasteType[]>;
  findCatalogWasteTypes(
    organizationId: string,
    clientId: string,
  ): Promise<ClientWasteType[]>;
  findWasteTypeOptionsPage(
    organizationId: string,
    clientId: string,
    serviceDate: string,
    query: ClientWasteTypeOptionsQuery,
  ): Promise<ClientWasteTypeOptionsPage>;
  describeRejection(
    organizationId: string,
    clientId: string,
    wasteTypeId: string,
  ): Promise<WasteTypeRejection>;
}
