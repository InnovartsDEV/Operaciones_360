import { BadRequestException, Injectable, Optional } from '@nestjs/common';
import type {
  CreateWasteRequest,
  TreatmentWithDisposalSite,
} from '@repo/shared';
import { PrismaService } from '../../platform/prisma/prisma.service';
import { isModuleEnabled } from '../../../lib/organization-modules';
import { TreatmentsService } from '../treatments/application/treatments.service';
import { ClientGeneratorsService } from '../../tms/fleets/client-generators/application/client-generators.service';
import type { TarifaResiduoSelectableFilter } from '../../tms/tariffs/domain/ports/tarifa-residuo.repository.port';
import type {
  OrderLineInput,
  OrderLineProfile,
  OrderLineRulesPort,
} from '../../pom/waste-requests/domain/ports/order-line-rules.port';
import {
  scopeRequestWithoutWaste,
  scopeRequestWithWaste,
} from '../../pom/waste-requests/domain/neutral-order-line-rules';

@Injectable()
export class WasteOrderRulesService implements OrderLineRulesPort {
  constructor(
    private readonly prisma: PrismaService,
    private readonly treatmentsService: TreatmentsService,
    @Optional()
    private readonly clientGenerators?: ClientGeneratorsService,
  ) {}

  private wasteEnabled(organizationId: string): Promise<boolean> {
    return isModuleEnabled(this.prisma, organizationId, 'WASTE');
  }

  async scopeRequest<T extends CreateWasteRequest>(
    organizationId: string,
    dto: T,
  ): Promise<T> {
    return (await this.wasteEnabled(organizationId))
      ? scopeRequestWithWaste(dto)
      : scopeRequestWithoutWaste(dto);
  }

  async resolveGenerators(
    organizationId: string,
    clientId: string,
    ids: readonly string[] | undefined,
  ): Promise<string[]> {
    if (!(await this.wasteEnabled(organizationId))) {
      return [];
    }
    const requested = [...new Set(ids ?? [])];
    if (!this.clientGenerators) return requested;
    if (requested.length === 0) {
      const own = await this.clientGenerators.ensureClientGenerator(
        organizationId,
        clientId,
      );
      if (!own) {
        throw new BadRequestException('Selecciona al menos un generador.');
      }
      return [own];
    }
    await this.clientGenerators.assertAllowed(
      organizationId,
      clientId,
      requested,
    );
    return requested;
  }

  async resolveLine(
    organizationId: string,
    line: OrderLineInput,
  ): Promise<OrderLineProfile> {
    const treatmentId = await this.resolveTreatmentId(
      organizationId,
      line.wasteTypeId,
      line.treatmentId,
    );
    const disposalSiteId = await this.resolveDisposalSiteId(
      line.wasteTypeId,
      treatmentId,
      line.disposalSiteId,
    );
    return { treatmentId, disposalSiteId };
  }

  async tariffFilter(
    organizationId: string,
    line: OrderLineInput,
  ): Promise<TarifaResiduoSelectableFilter> {
    const treatmentId = line.treatmentId ?? null;
    if (!(await this.wasteEnabled(organizationId))) {
      return { wasteTypeId: line.wasteTypeId };
    }
    if (!treatmentId) {
      throw new BadRequestException(
        'Seleccione un tratamiento para aplicar la tarifa de residuo.',
      );
    }
    return { wasteTypeId: line.wasteTypeId, tratamientoId: treatmentId };
  }

  async lineCatalog(
    organizationId: string,
    wasteTypeId: string,
  ): Promise<TreatmentWithDisposalSite[]> {
    if (!(await this.wasteEnabled(organizationId))) return [];
    return this.treatmentsService.findByWasteType(organizationId, wasteTypeId);
  }

  async completeFromTariff(
    line: OrderLineInput,
    tariffTreatmentId: string | null,
  ): Promise<OrderLineProfile> {
    const treatmentId = line.treatmentId ?? tariffTreatmentId;
    const disposalSiteId = line.treatmentId
      ? (line.disposalSiteId ?? null)
      : await this.resolveDisposalSiteId(
          line.wasteTypeId,
          treatmentId,
          undefined,
        );
    return { treatmentId, disposalSiteId };
  }

  async resolveDisposalSiteId(
    wasteTypeId: string,
    treatmentId: string | null,
    clientValue: string | null | undefined,
  ): Promise<string | null> {
    const link = treatmentId
      ? await this.prisma.wasteTreatmentRule.findUnique({
          where: {
            tratamientoId_wasteTypeId: {
              tratamientoId: treatmentId,
              wasteTypeId,
            },
          },
          select: { disposalSiteId: true },
        })
      : null;
    const derived = link?.disposalSiteId ?? null;
    if (clientValue && clientValue !== derived) {
      throw new BadRequestException(
        'La celda de disposición no corresponde al tipo de residuo seleccionado.',
      );
    }
    return derived;
  }

  private async resolveTreatmentId(
    organizationId: string,
    wasteTypeId: string,
    clientValue: string | null | undefined,
  ): Promise<string | null> {
    if (!clientValue) return null;
    const applicable = await this.treatmentsService.findByWasteType(
      organizationId,
      wasteTypeId,
    );
    if (!applicable.some((t) => t.id === clientValue)) {
      throw new BadRequestException(
        'El tratamiento seleccionado no aplica al tipo de residuo.',
      );
    }
    return clientValue;
  }
}
