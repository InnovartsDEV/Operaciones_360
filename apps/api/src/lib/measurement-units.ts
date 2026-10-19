import type { Prisma, PrismaClient } from '@prisma/client';
import {
  MEASUREMENT_UNIT_FACTOR_ATTRIBUTE,
  STANDARD_MEASUREMENT_UNITS,
  WASTE_REQUEST_CATALOG_CODES,
} from '@repo/shared';

type UnitsDb = Pick<PrismaClient, 'parameterType' | 'parameter'>;

export type EnsureUnitsResult = {
  created: number;
  updated: number;
  deactivated: string[];
};

export async function ensureStandardMeasurementUnits(
  prisma: UnitsDb,
  organizationId: string,
): Promise<EnsureUnitsResult> {
  const type = await prisma.parameterType.findFirst({
    where: {
      code: WASTE_REQUEST_CATALOG_CODES.measurementUnit,
      isSystem: true,
      organizationId: null,
    },
  });
  const result: EnsureUnitsResult = {
    created: 0,
    updated: 0,
    deactivated: [],
  };
  if (!type) return result;

  const current = await prisma.parameter.findMany({
    where: {
      parameterTypeId: type.id,
      organizationId,
    },
  });
  const matchedIds = new Set<string>();

  for (const unit of STANDARD_MEASUREMENT_UNITS) {
    const attributes = {
      [MEASUREMENT_UNIT_FACTOR_ATTRIBUTE]: unit.factor,
    } as Prisma.InputJsonValue;
    const existing =
      current.find((p) => p.code === unit.code) ??
      current.find(
        (p) =>
          !matchedIds.has(p.id) &&
          p.name.trim().toLowerCase() === unit.name.toLowerCase(),
      );

    if (!existing) {
      await prisma.parameter.create({
        data: {
          parameterTypeId: type.id,
          organizationId,
          code: unit.code,
          name: unit.name,
          active: true,
          attributes,
        },
      });
      result.created += 1;
      continue;
    }

    matchedIds.add(existing.id);
    await prisma.parameter.update({
      where: { id: existing.id },
      data: {
        code: unit.code,
        name: unit.name,
        active: true,
        deletedAt: null,
        attributes,
      },
    });
    result.updated += 1;
  }

  for (const legacy of current) {
    if (matchedIds.has(legacy.id)) continue;
    if (STANDARD_MEASUREMENT_UNITS.some((u) => u.code === legacy.code))
      continue;
    if (!legacy.active || legacy.deletedAt) continue;
    await prisma.parameter.update({
      where: { id: legacy.id },
      data: { active: false },
    });
    result.deactivated.push(`${legacy.code} (${legacy.name})`);
  }

  return result;
}
