import { Injectable } from '@nestjs/common';
import {
  VEHICLE_DOCUMENT_CATALOG_CODE,
  parseVehicleDocumentAttributes,
} from '@repo/shared';
import { PrismaService } from '../../../platform/prisma/prisma.service';

export type VehicleDocumentCatalogItem = {
  code: string;
  label: string;
  active: boolean;
  required: boolean;
  requiresExpiry: boolean;
};

function toAttributeRecord(raw: unknown): Record<string, unknown> {
  return typeof raw === 'object' && raw !== null && !Array.isArray(raw)
    ? (raw as Record<string, unknown>)
    : {};
}

@Injectable()
export class VehicleDocumentCatalogService {
  constructor(private readonly prisma: PrismaService) {}

  async findActive(
    organizationId: string,
  ): Promise<VehicleDocumentCatalogItem[]> {
    const items = await this.findAll(organizationId);
    return items.filter((item) => item.active);
  }

  async findAll(organizationId: string): Promise<VehicleDocumentCatalogItem[]> {
    const type = await this.prisma.parameterType.findFirst({
      where: {
        code: VEHICLE_DOCUMENT_CATALOG_CODE,
        organizationId: null,
        isSystem: true,
        deletedAt: null,
      },
      select: { id: true },
    });
    if (!type) return [];
    const rows = await this.prisma.parameter.findMany({
      where: {
        organizationId,
        parameterTypeId: type.id,
        deletedAt: null,
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: { code: true, name: true, active: true, attributes: true },
    });
    return rows.map((row) => {
      const attributes = parseVehicleDocumentAttributes(
        toAttributeRecord(row.attributes),
      );
      return {
        code: row.code,
        label: row.name,
        active: row.active,
        required: attributes.required,
        requiresExpiry: attributes.requiresExpiry,
      };
    });
  }
}
