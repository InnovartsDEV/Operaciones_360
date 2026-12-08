import { Injectable } from '@nestjs/common';
import { TreatmentsService } from '../../../bioger-360/treatments/application/treatments.service';
import type {
  CatalogTreatment,
  WasteTreatmentCatalogPort,
} from '../../../tms/domain/ports/waste-treatment-catalog.port';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class TreatmentCatalogAdapter implements WasteTreatmentCatalogPort {
  constructor(private readonly treatmentsService: TreatmentsService) {}

  async findTreatmentsByWasteTypes(
    organizationId: string,
    wasteTypeIds: string[],
  ): Promise<Record<string, CatalogTreatment[]>> {
    const unique = [...new Set(wasteTypeIds)];
    const results = await Promise.all(
      unique.map(async (wasteTypeId) => {
        if (!UUID_PATTERN.test(wasteTypeId)) {
          return [wasteTypeId, [] as CatalogTreatment[]] as const;
        }
        const treatments = await this.treatmentsService.findByWasteType(
          organizationId,
          wasteTypeId,
        );
        return [
          wasteTypeId,
          treatments.map((treatment) => ({
            id: treatment.id,
            name: treatment.name,
            disposalSite: treatment.disposalSite,
          })),
        ] as const;
      }),
    );
    return Object.fromEntries(results);
  }
}
