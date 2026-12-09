import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../../platform/prisma/prisma.service';
import type { CodeNameRef } from '../../tms/tariffs/domain/entities/tarifa.entity';
import {
  tariffPairKey,
  type TariffExtensionPort,
  type TariffTreatmentPair,
} from '../../tms/tariffs/domain/ports/tariff-extension.port';

const refSelect = { id: true, code: true, name: true } as const;

type WasteDimensionRow = {
  wasteDimension?: {
    treatmentId: string;
    treatment?: CodeNameRef | null;
  } | null;
};

@Injectable()
export class WasteTariffExtension implements TariffExtensionPort {
  constructor(private readonly prisma: PrismaService) {}

  readonly include = {
    wasteDimension: {
      select: { treatmentId: true, treatment: { select: refSelect } },
    },
  } satisfies Prisma.TariffInclude;

  readonly treatmentSelect = {
    wasteDimension: { select: { treatmentId: true } },
  } satisfies Prisma.TariffSelect;

  readonly keys = ['wasteDimension'] as const;

  treatmentIdOf(row: object): string | null {
    return (row as WasteDimensionRow).wasteDimension?.treatmentId ?? null;
  }

  treatmentOf(row: object): CodeNameRef | null {
    return (row as WasteDimensionRow).wasteDimension?.treatment ?? null;
  }

  whereTreatment(
    treatmentId: string | null | undefined,
  ): Prisma.TariffWhereInput {
    if (treatmentId) return { wasteDimension: { treatmentId } };
    if (treatmentId === null) return { wasteDimension: { is: null } };
    return {};
  }

  create(treatmentId: string | null | undefined) {
    return treatmentId ? { wasteDimension: { create: { treatmentId } } } : {};
  }

  update(treatmentId: string | null | undefined) {
    return treatmentId
      ? {
          wasteDimension: {
            upsert: { create: { treatmentId }, update: { treatmentId } },
          },
        }
      : {};
  }

  async disposalSites(
    pairs: readonly TariffTreatmentPair[],
  ): Promise<Map<string, CodeNameRef | null>> {
    const map = new Map<string, CodeNameRef | null>();
    if (pairs.length === 0) return map;
    const links = await this.prisma.wasteTreatmentRule.findMany({
      where: {
        OR: pairs.map((pair) => ({
          tratamientoId: pair.treatmentId,
          wasteTypeId: pair.itemTypeId,
        })),
      },
      select: {
        tratamientoId: true,
        wasteTypeId: true,
        disposalSite: { select: refSelect },
      },
    });
    for (const link of links) {
      map.set(
        tariffPairKey(link.tratamientoId, link.wasteTypeId),
        link.disposalSite,
      );
    }
    return map;
  }
}
