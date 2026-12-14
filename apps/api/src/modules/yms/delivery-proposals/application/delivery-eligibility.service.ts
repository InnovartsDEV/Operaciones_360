import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import {
  CLIENT_DELIVERY_NO_CONTRACT_MESSAGE,
  ORDER_CONTRACTED_CATEGORIES,
  WASTE_REQUEST_CATALOG_CODES,
} from '@repo/shared';
import { bogotaTodayDate } from '../../../../common/date/bogota-date';
import { PrismaService } from '../../../platform/prisma/prisma.service';

export const ELIGIBLE_REFERENCE_ORDERS: Prisma.OrderWhereInput = {
  workflowState: { category: { in: [...ORDER_CONTRACTED_CATEGORIES] } },
};

export type EligibleRequest = {
  id: string;
  folio: string;
  contractStartDate: string;
  contractEndDate: string;
  wasteTypeIds: Set<string>;
};

export type EligibleWasteInput = {
  wasteTypeId: string;
  quantity: number | null;
  measurementUnitId: string | null;
};

function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

@Injectable()
export class DeliveryEligibilityService {
  constructor(private readonly prisma: PrismaService) {}

  todayIso(): string {
    return isoDate(bogotaTodayDate());
  }

  assertNotPast(date: string): void {
    if (date < this.todayIso()) {
      throw new BadRequestException('La fecha no puede ser anterior a hoy.');
    }
  }

  async requireClientId(
    userId: string,
    organizationId: string,
  ): Promise<string> {
    const account = await this.prisma.clientPortalAccount.findFirst({
      where: { userId, organizationId, client: { deletedAt: null } },
      select: { clientId: true },
    });
    if (!account) {
      throw new ForbiddenException(
        'No tienes acceso al portal de esta organización.',
      );
    }
    return account.clientId;
  }

  async requireEligible(
    organizationId: string,
    clientId: string,
    wasteRequestId: string,
    fromDate: string,
    toDate: string,
  ): Promise<EligibleRequest> {
    const request = await this.prisma.order.findFirst({
      where: {
        id: wasteRequestId,
        organizationId,
        clientId,
        deletedAt: null,
        requiresTransport: false,
        ...ELIGIBLE_REFERENCE_ORDERS,
      },
      select: {
        id: true,
        folio: true,
        contract: {
          select: { contractStartDate: true, contractEndDate: true },
        },
        items: { select: { wasteTypeId: true } },
      },
    });
    const start = request?.contract?.contractStartDate;
    const end = request?.contract?.contractEndDate;
    if (!request || !start || !end) {
      throw new ConflictException(CLIENT_DELIVERY_NO_CONTRACT_MESSAGE);
    }
    const contractStartDate = isoDate(start);
    const contractEndDate = isoDate(end);
    if (fromDate < contractStartDate || toDate > contractEndDate) {
      throw new ConflictException(CLIENT_DELIVERY_NO_CONTRACT_MESSAGE);
    }
    return {
      id: request.id,
      folio: request.folio,
      contractStartDate,
      contractEndDate,
      wasteTypeIds: new Set(request.items.map((item) => item.wasteTypeId)),
    };
  }

  async assertWastes(
    organizationId: string,
    reference: EligibleRequest,
    wastes: EligibleWasteInput[],
  ): Promise<void> {
    if (
      wastes.some((waste) => !reference.wasteTypeIds.has(waste.wasteTypeId))
    ) {
      throw new BadRequestException(
        'Solo puedes entregar los residuos de la solicitud de referencia.',
      );
    }
    if (
      wastes.some(
        (waste) => waste.quantity === null || !waste.measurementUnitId,
      )
    ) {
      throw new BadRequestException('Indica cantidad y unidad de medida.');
    }
    const unitIds = [
      ...new Set(wastes.map((waste) => waste.measurementUnitId as string)),
    ];
    const valid = await this.prisma.parameter.count({
      where: {
        id: { in: unitIds },
        organizationId,
        active: true,
        deletedAt: null,
        parameterType: {
          code: WASTE_REQUEST_CATALOG_CODES.measurementUnit,
          deletedAt: null,
        },
      },
    });
    if (valid !== unitIds.length) {
      throw new BadRequestException(
        'Una o más unidades de medida no son válidas.',
      );
    }
  }
}
