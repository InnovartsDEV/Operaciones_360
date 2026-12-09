import { Injectable } from '@nestjs/common';
import type { DisposalSiteTreatmentLink } from '@repo/shared';
import { PrismaService } from '../../platform/prisma/prisma.service';
import type { DisposalSiteTreatmentLinksPort } from '../../tms/disposal-sites/domain/ports/disposal-site-treatment-links.port';

const REF_SELECT = { id: true, code: true, name: true } as const;

@Injectable()
export class WasteDisposalSiteTreatmentLinks implements DisposalSiteTreatmentLinksPort {
  constructor(private readonly prisma: PrismaService) {}

  async findTreatmentLinks(id: string): Promise<DisposalSiteTreatmentLink[]> {
    const links = await this.prisma.wasteTreatmentRule.findMany({
      where: { disposalSiteId: id, tratamiento: { deletedAt: null } },
      select: {
        id: true,
        wasteType: { select: REF_SELECT },
        tratamiento: { select: REF_SELECT },
      },
      orderBy: [
        { wasteType: { name: 'asc' } },
        { tratamiento: { name: 'asc' } },
      ],
    });
    return links.map((link) => ({
      id: link.id,
      wasteType: link.wasteType,
      treatment: link.tratamiento,
    }));
  }

  countActiveTreatmentLinks(id: string): Promise<number> {
    return this.prisma.wasteTreatmentRule.count({
      where: {
        disposalSiteId: id,
        tratamiento: { deletedAt: null, active: true },
      },
    });
  }
}
