import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type {
  OrderExtensionFields,
  OrderExtensionInput,
  OrderExtensionPort,
  OrderLineExtensionFields,
  OrderLineExtensionInput,
} from '../../pom/waste-requests/domain/ports/order-extension.port';
import {
  createOrderLineWaste,
  createOrderWaste,
  ORDER_LINE_WASTE_SELECT,
  ORDER_WASTE_SELECT,
  orderLineWasteFields,
  orderWasteFields,
  type OrderLineWasteRow,
  type OrderWasteFields,
} from './order-waste-profile';

const GENERATORS_INCLUDE = {
  select: {
    generador: {
      select: {
        id: true,
        name: true,
        documentTypeId: true,
        documentNumber: true,
        documentType: { select: { name: true } },
      },
    },
  },
} satisfies Prisma.Order$generadoresArgs;

type OrderWasteRow = {
  wasteProfile?: OrderWasteFields | null;
  generadores?: Prisma.OrderWasteGeneratorGetPayload<
    typeof GENERATORS_INCLUDE
  >[];
};

type OrderLineRow = { wasteProfile?: OrderLineWasteRow };

function generatorsCreate(generatorIds: readonly string[]) {
  return {
    create: generatorIds.map((generadorId) => ({ generadorId })),
  };
}

@Injectable()
export class WasteOrderExtension implements OrderExtensionPort {
  readonly orderInclude = {
    wasteProfile: { select: ORDER_WASTE_SELECT },
    generadores: GENERATORS_INCLUDE,
  } satisfies Prisma.OrderInclude;

  readonly lineInclude = {
    wasteProfile: { select: ORDER_LINE_WASTE_SELECT },
  } satisfies Prisma.OrderLineInclude;

  readonly orderKeys = ['wasteProfile', 'generadores'] as const;

  readonly lineKeys = ['wasteProfile'] as const;

  orderCreate(input: OrderExtensionInput) {
    return {
      wasteProfile: createOrderWaste(input),
      generadores: generatorsCreate(input.generatorIds),
    };
  }

  orderUpdate(input: OrderExtensionInput) {
    return {
      wasteProfile: createOrderWaste(input),
      generadores: generatorsCreate(input.generatorIds),
    };
  }

  lineCreate(input: OrderLineExtensionInput) {
    return { wasteProfile: createOrderLineWaste(input) };
  }

  lineUpdate(input: Required<OrderLineExtensionInput>) {
    const profile = {
      treatmentId: input.treatmentId,
      disposalSiteId: input.disposalSiteId,
    };
    return { wasteProfile: { upsert: { create: profile, update: profile } } };
  }

  async clearOrder(tx: Prisma.TransactionClient, orderId: string) {
    await tx.orderWasteGenerator.deleteMany({
      where: { wasteRequestId: orderId },
    });
    await tx.orderWaste.deleteMany({ where: { orderId } });
  }

  lineWhereTreatment(treatmentId: string): Prisma.OrderLineWhereInput {
    return { wasteProfile: { is: { treatmentId } } };
  }

  orderFields(row: object): OrderExtensionFields {
    const { wasteProfile, generadores } = row as OrderWasteRow;
    return {
      ...orderWasteFields(wasteProfile),
      generators: (generadores ?? [])
        .map(({ generador }) => ({
          id: generador.id,
          name: generador.name,
          documentTypeId: generador.documentTypeId,
          documentTypeName: generador.documentType?.name ?? null,
          documentNumber: generador.documentNumber,
        }))
        .sort((a, b) => a.name.localeCompare(b.name, 'es')),
    };
  }

  lineFields(row: object): OrderLineExtensionFields {
    return orderLineWasteFields((row as OrderLineRow).wasteProfile);
  }
}
