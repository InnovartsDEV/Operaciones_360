import type { Prisma, PrismaClient } from '@prisma/client';
import { STANDARD_CATALOGS, type StandardCatalogsResult } from '@repo/shared';

type CatalogsDb = Pick<PrismaClient, 'parameterType' | 'parameter'>;

const normalize = (value: string) => value.trim().toLowerCase();

export async function ensureStandardCatalogs(
  prisma: CatalogsDb,
  organizationId: string,
): Promise<StandardCatalogsResult> {
  const result: StandardCatalogsResult = { created: [] };
  for (const catalog of STANDARD_CATALOGS) {
    const type = await prisma.parameterType.findFirst({
      where: { code: catalog.typeCode, isSystem: true, organizationId: null },
      select: { id: true },
    });
    if (!type) continue;
    const current = await prisma.parameter.findMany({
      where: { parameterTypeId: type.id, organizationId, deletedAt: null },
      select: { code: true, name: true },
    });
    const codes = new Set(current.map((p) => normalize(p.code)));
    const names = new Set(current.map((p) => normalize(p.name)));
    const missing = catalog.entries.filter(
      (entry) =>
        !codes.has(normalize(entry.code)) && !names.has(normalize(entry.name)),
    );
    if (missing.length === 0) continue;
    await prisma.parameter.createMany({
      data: missing.map((entry) => ({
        parameterTypeId: type.id,
        organizationId,
        code: entry.code,
        name: entry.name,
        active: true,
        attributes: (entry.attributes ?? {}) as Prisma.InputJsonValue,
      })),
    });
    result.created.push({
      typeCode: catalog.typeCode,
      codes: missing.map((entry) => entry.code),
    });
  }
  return result;
}
