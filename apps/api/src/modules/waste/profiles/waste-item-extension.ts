import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type {
  ItemExtensionFields,
  ItemExtensionInput,
  ItemExtensionPort,
} from '../../tms/waste-types/domain/ports/item-extension.port';
import {
  WITH_WASTE_PROFILE,
  createWasteProfile,
  updateWasteProfile,
  wasteFlags,
  type WasteProfileRow,
} from '../../../lib/item-type-waste-profile';

@Injectable()
export class WasteItemExtension implements ItemExtensionPort {
  readonly include = WITH_WASTE_PROFILE;

  readonly keys = ['wasteProfile'] as const;

  create(input: ItemExtensionInput) {
    return { wasteProfile: createWasteProfile(input) };
  }

  async update(
    db: Prisma.TransactionClient,
    itemTypeId: string,
    input: ItemExtensionInput,
  ) {
    const profile = await db.itemTypeWasteProfile.findUnique({
      where: { itemTypeId },
      select: { itemTypeId: true },
    });
    return { wasteProfile: updateWasteProfile(input, profile !== null) };
  }

  fields(row: object): ItemExtensionFields {
    return wasteFlags((row as { wasteProfile?: WasteProfileRow }).wasteProfile);
  }

  countReferences(db: Prisma.TransactionClient, itemTypeId: string) {
    return db.wasteTreatmentRule.count({ where: { wasteTypeId: itemTypeId } });
  }
}
