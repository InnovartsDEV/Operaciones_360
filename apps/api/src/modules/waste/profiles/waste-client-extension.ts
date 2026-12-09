import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type {
  ClientExtensionFields,
  ClientExtensionInput,
  ClientExtensionPort,
} from '../../tms/clients/domain/ports/client-extension.port';
import {
  WITH_CLIENT_WASTE_PROFILE,
  clientWasteFields,
  createClientWasteProfile,
  updateClientWasteProfile,
  type ClientWasteFields,
} from './client-waste-profile';

@Injectable()
export class WasteClientExtension implements ClientExtensionPort {
  readonly include = WITH_CLIENT_WASTE_PROFILE;

  readonly keys = ['wasteProfile'] as const;

  create(input: ClientExtensionInput) {
    return { wasteProfile: createClientWasteProfile(input) };
  }

  async update(
    db: Prisma.TransactionClient,
    clientId: string,
    input: ClientExtensionInput,
  ) {
    const profile = await db.clientWasteProfile.findUnique({
      where: { clientId },
      select: { clientId: true },
    });
    return { wasteProfile: updateClientWasteProfile(input, profile !== null) };
  }

  fields(row: object): ClientExtensionFields {
    return clientWasteFields(
      (row as { wasteProfile?: ClientWasteFields | null }).wasteProfile,
    );
  }
}
