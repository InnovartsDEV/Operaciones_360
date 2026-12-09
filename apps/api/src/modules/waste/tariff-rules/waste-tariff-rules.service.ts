import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../../platform/prisma/prisma.service';
import { isModuleEnabled } from '../../../lib/organization-modules';
import type {
  TariffItemRulesPort,
  TreatmentScoped,
} from '../../tms/tariffs/domain/ports/tariff-item-rules.port';

@Injectable()
export class WasteTariffRulesService implements TariffItemRulesPort {
  constructor(private readonly prisma: PrismaService) {}

  async scopeTreatment<T extends TreatmentScoped>(
    organizationId: string,
    dto: T,
    isNew: boolean,
  ): Promise<T> {
    if (!(await isModuleEnabled(this.prisma, organizationId, 'WASTE'))) {
      return { ...dto, tratamientoId: undefined };
    }
    if (isNew && !dto.tratamientoId) {
      throw new BadRequestException('Seleccione un tratamiento.');
    }
    return dto;
  }

  async treatmentExists(
    organizationId: string,
    treatmentId: string,
  ): Promise<boolean> {
    const treatment = await this.prisma.wasteTreatment.findFirst({
      where: { id: treatmentId, organizationId, deletedAt: null },
      select: { id: true },
    });
    return treatment !== null;
  }

  async treatmentAppliesTo(
    treatmentId: string,
    itemTypeId: string,
  ): Promise<boolean> {
    const pair = await this.prisma.wasteTreatmentRule.findUnique({
      where: {
        tratamientoId_wasteTypeId: {
          tratamientoId: treatmentId,
          wasteTypeId: itemTypeId,
        },
      },
      select: { id: true },
    });
    return pair !== null;
  }
}
