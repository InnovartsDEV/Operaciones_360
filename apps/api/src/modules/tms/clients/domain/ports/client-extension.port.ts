import type { Prisma } from '@prisma/client';
import type { Client } from '../entities/client.entity';

export const CLIENT_EXTENSION = Symbol('CLIENT_EXTENSION');

export type ClientExtensionFields = Pick<
  Client,
  | 'isHospital'
  | 'isShip'
  | 'domiciliary'
  | 'environmentalAuthorityNum'
  | 'isRouteSheet'
  | 'validationType'
>;

export type ClientExtensionInput = Partial<ClientExtensionFields>;

export interface ClientExtensionPort {
  readonly include: Prisma.ClientInclude;
  readonly keys: readonly string[];
  create(
    input: ClientExtensionInput,
  ): Partial<Prisma.ClientUncheckedCreateInput>;
  update(
    db: Prisma.TransactionClient,
    clientId: string,
    input: ClientExtensionInput,
  ): Promise<Partial<Prisma.ClientUncheckedUpdateInput>>;
  fields(row: object): ClientExtensionFields;
}
