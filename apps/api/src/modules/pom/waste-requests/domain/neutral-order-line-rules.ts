import { BadRequestException } from '@nestjs/common';
import type { CreateWasteRequest } from '@repo/shared';
import type {
  OrderLineInput,
  OrderLineProfile,
  OrderLineRulesPort,
} from './ports/order-line-rules.port';

const NO_DROPOFF = {
  dropoffAddress: null,
  dropoffDepartment: null,
  dropoffCity: null,
  dropoffLat: null,
  dropoffLng: null,
};

export function scopeRequestWithoutWaste<T extends CreateWasteRequest>(
  dto: T,
): T {
  if (
    dto.requiresTransport &&
    (!dto.dropoffAddress || !dto.dropoffDepartment || !dto.dropoffCity)
  ) {
    throw new BadRequestException(
      'Indica la dirección, el departamento y la ciudad de entrega.',
    );
  }
  return {
    ...dto,
    ...(dto.requiresTransport ? {} : NO_DROPOFF),
    isPublicUtility: false,
    nuapCode: null,
    contractType: null,
    generatorIds: [],
    items: dto.items.map((item) => ({
      ...item,
      treatmentId: null,
      disposalSiteId: null,
    })),
  };
}

export function scopeRequestWithWaste<T extends CreateWasteRequest>(dto: T): T {
  if (!dto.contractType) {
    throw new BadRequestException(
      'contractType: Selecciona el tipo de recurso (público, privado o ambos).',
    );
  }
  return { ...dto, ...NO_DROPOFF };
}

export const NEUTRAL_ORDER_LINE_RULES: OrderLineRulesPort = {
  scopeRequest<T extends CreateWasteRequest>(
    _organizationId: string,
    dto: T,
  ): Promise<T> {
    return Promise.resolve().then(() => scopeRequestWithoutWaste(dto));
  },
  resolveGenerators: () => Promise.resolve([]),
  resolveLine: (): Promise<OrderLineProfile> =>
    Promise.resolve({ treatmentId: null, disposalSiteId: null }),
  tariffFilter: (_organizationId: string, line: OrderLineInput) =>
    Promise.resolve({ wasteTypeId: line.wasteTypeId }),
  lineCatalog: () => Promise.resolve([]),
  completeFromTariff: (
    line: OrderLineInput,
    tariffTreatmentId: string | null,
  ): Promise<OrderLineProfile> =>
    Promise.resolve({
      treatmentId: line.treatmentId ?? tariffTreatmentId,
      disposalSiteId: line.treatmentId ? (line.disposalSiteId ?? null) : null,
    }),
};
