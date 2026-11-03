import type {
  ClientTariffGeneration,
  ClientTariffVersion,
} from '../entities/client-tariff-generation.entity';

export const CLIENT_TARIFF_GENERATION_REPOSITORY = Symbol(
  'CLIENT_TARIFF_GENERATION_REPOSITORY',
);

export type ClientTariffGenerationToCreate = Omit<
  ClientTariffGeneration,
  'id' | 'createdAt'
>;

export type ClientTariffVersionToCreate = Omit<
  ClientTariffVersion,
  | 'id'
  | 'generacionId'
  | 'organizationId'
  | 'clientId'
  | 'supersededAt'
  | 'supersededById'
  | 'createdAt'
>;

export type SavedClientTariffGeneration = {
  generation: ClientTariffGeneration;
  versions: ClientTariffVersion[];
  created: boolean;
};

export interface ClientTariffGenerationRepositoryPort {
  findByWasteRequest(
    wasteRequestId: string,
  ): Promise<SavedClientTariffGeneration | null>;
  create(
    generation: ClientTariffGenerationToCreate,
    versions: ClientTariffVersionToCreate[],
  ): Promise<SavedClientTariffGeneration>;
}
