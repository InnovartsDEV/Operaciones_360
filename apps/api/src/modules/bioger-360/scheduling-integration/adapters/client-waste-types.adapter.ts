import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { isHazardousWasteType, isOrdinaryWasteType } from '@repo/shared';
import { PrismaService } from '../../../platform/prisma/prisma.service';
import { escapeLike } from '../../../../common/sql/search-sql';
import {
  WASTE_PROFILE_SELECT,
  wasteFlags,
} from '../../../../lib/item-type-waste-profile';
import { asItemUnit } from '../../../../lib/tariff-rows';
import type {
  ClientWasteType,
  ClientWasteTypeOptionsPage,
  ClientWasteTypeOptionsQuery,
  ClientWasteTypesPort,
  WasteTypeRejection,
} from '../../../route-scheduling/domain/ports/client-waste-types.port';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class ClientWasteTypesAdapter implements ClientWasteTypesPort {
  constructor(private readonly prisma: PrismaService) {}

  async findAllowedWasteTypes(
    organizationId: string,
    clientId: string,
    serviceDate: string,
  ): Promise<ClientWasteType[]> {
    if (!UUID_PATTERN.test(clientId)) return [];
    const date = new Date(`${serviceDate}T00:00:00.000Z`);

    const client = await this.prisma.client.findFirst({
      where: { id: clientId, organizationId },
      select: { id: true, wasteProfile: { select: { domiciliary: true } } },
    });
    if (!client) return [];

    const assignments = await this.prisma.clientTariff.findMany({
      where: {
        clientId,
        AND: [
          { OR: [{ validFrom: null }, { validFrom: { lte: date } }] },
          { OR: [{ validUntil: null }, { validUntil: { gte: date } }] },
        ],
        tariff: {
          organizationId,
          basis: 'ITEM_UNIT',
          status: 'ACTIVA',
          deletedAt: null,
          OR: [{ expiresAt: null }, { expiresAt: { gte: date } }],
        },
      },
      select: {
        tariff: { select: { itemTypeId: true } },
      },
    });
    const wasteTypeIds = [
      ...new Set(
        assignments.map((assignment) => assignment.tariff.itemTypeId ?? ''),
      ),
    ];
    if (wasteTypeIds.length === 0) return [];

    return this.loadWasteTypes(
      { id: { in: wasteTypeIds }, organizationId },
      client.wasteProfile?.domiciliary ?? false,
    );
  }

  async findWasteTypeOptionsPage(
    organizationId: string,
    clientId: string,
    serviceDate: string,
    query: ClientWasteTypeOptionsQuery,
  ): Promise<ClientWasteTypeOptionsPage> {
    const empty: ClientWasteTypeOptionsPage = {
      source: 'CATALOGO',
      items: [],
      total: 0,
      defaultIds: [],
    };
    if (!UUID_PATTERN.test(clientId)) return empty;
    const client = await this.prisma.client.findFirst({
      where: { id: clientId, organizationId },
      select: { wasteProfile: { select: { domiciliary: true } } },
    });
    if (!client) return empty;

    const date = new Date(`${serviceDate}T00:00:00.000Z`);
    const assignments = await this.prisma.clientTariff
      .findMany({
        where: {
          clientId,
          AND: [
            { OR: [{ validFrom: null }, { validFrom: { lte: date } }] },
            { OR: [{ validUntil: null }, { validUntil: { gte: date } }] },
          ],
          tariff: {
            organizationId,
            basis: 'ITEM_UNIT',
            status: 'ACTIVA',
            deletedAt: null,
            OR: [{ expiresAt: null }, { expiresAt: { gte: date } }],
          },
        },
        select: {
          tariff: {
            select: {
              itemTypeId: true,
              measurementUnitId: true,
              wasteDimension: { select: { treatmentId: true } },
            },
          },
        },
      })
      .then((rows) =>
        rows.map((row) => ({ tarifaResiduo: asItemUnit(row.tariff) })),
      );
    const tariffIds = [
      ...new Set(
        assignments.map((assignment) => assignment.tarifaResiduo.wasteTypeId),
      ),
    ];
    const source = tariffIds.length > 0 ? 'TARIFA' : 'CATALOGO';

    const base = [
      Prisma.sql`organization_id = ${organizationId}::uuid`,
      source === 'TARIFA'
        ? Prisma.sql`id = ANY(${tariffIds}::uuid[])`
        : Prisma.sql`active = true AND deleted_at IS NULL`,
    ];
    if (!client.wasteProfile?.domiciliary) {
      base.push(
        Prisma.sql`NOT EXISTS (SELECT 1 FROM item_type_waste_profiles p WHERE p.item_type_id = item_types.id AND p.ordinary)`,
      );
    }

    const filters = [...base];
    if (query.ids) {
      const ids = query.ids.filter((id) => UUID_PATTERN.test(id));
      filters.push(
        ids.length > 0
          ? Prisma.sql`id = ANY(${ids}::uuid[])`
          : Prisma.sql`false`,
      );
    }
    const search = query.search?.trim();
    if (search) {
      const pattern = `%${escapeLike(search)}%`;
      filters.push(
        Prisma.sql`(f_unaccent(name) ILIKE f_unaccent(${pattern}) OR f_unaccent(code) ILIKE f_unaccent(${pattern}))`,
      );
    }
    const where = Prisma.join(filters, ' AND ');

    const [rows, counts, defaults] = await Promise.all([
      this.prisma.$queryRaw<{ id: string }[]>(
        Prisma.sql`SELECT id FROM item_types WHERE ${where} ORDER BY f_unaccent(name) ASC, id ASC LIMIT ${query.limit} OFFSET ${query.offset}`,
      ),
      this.prisma.$queryRaw<{ total: bigint }[]>(
        Prisma.sql`SELECT COUNT(*) AS total FROM item_types WHERE ${where}`,
      ),
      source === 'TARIFA'
        ? this.prisma.$queryRaw<{ id: string }[]>(
            Prisma.sql`SELECT id FROM item_types WHERE ${Prisma.join(base, ' AND ')}`,
          )
        : Promise.resolve<{ id: string }[]>([]),
    ]);
    const pageIds = rows.map((row) => row.id);
    if (pageIds.length === 0) {
      return {
        source,
        items: [],
        total: Number(counts[0]?.total ?? 0),
        defaultIds: defaults.map((row) => row.id),
      };
    }

    const sites = await this.loadDisposalSites(
      organizationId,
      source === 'TARIFA'
        ? {
            OR: assignments.flatMap(({ tarifaResiduo }) =>
              pageIds.includes(tarifaResiduo.wasteTypeId) &&
              tarifaResiduo.tratamientoId
                ? [
                    {
                      wasteTypeId: tarifaResiduo.wasteTypeId,
                      tratamientoId: tarifaResiduo.tratamientoId,
                    },
                  ]
                : [],
            ),
          }
        : { wasteTypeId: { in: pageIds } },
    );
    const loaded = await this.loadWasteTypes(
      { id: { in: pageIds }, organizationId },
      true,
      sites,
    );
    const byId = new Map(loaded.map((wasteType) => [wasteType.id, wasteType]));
    return {
      source,
      items: pageIds
        .map((id) => byId.get(id))
        .filter((wasteType): wasteType is ClientWasteType => !!wasteType),
      total: Number(counts[0]?.total ?? 0),
      defaultIds: defaults.map((row) => row.id),
    };
  }

  async findCatalogWasteTypes(
    organizationId: string,
    clientId: string,
  ): Promise<ClientWasteType[]> {
    if (!UUID_PATTERN.test(clientId)) return [];
    const client = await this.prisma.client.findFirst({
      where: { id: clientId, organizationId },
      select: { wasteProfile: { select: { domiciliary: true } } },
    });
    if (!client) return [];
    return this.loadWasteTypes(
      this.activeCatalogWhere(organizationId),
      client.wasteProfile?.domiciliary ?? false,
    );
  }

  private async loadDisposalSites(
    organizationId: string,
    where: Prisma.WasteTreatmentRuleWhereInput,
  ): Promise<Map<string, string[]>> {
    const links = await this.prisma.wasteTreatmentRule.findMany({
      where: {
        AND: [
          where,
          {
            tratamiento: { organizationId, active: true, deletedAt: null },
            disposalSite: { organizationId, active: true, deletedAt: null },
          },
        ],
      },
      select: { wasteTypeId: true, disposalSiteId: true },
    });
    const sites = new Map<string, string[]>();
    for (const link of links) {
      if (!link.disposalSiteId) continue;
      const current = sites.get(link.wasteTypeId) ?? [];
      if (!current.includes(link.disposalSiteId)) {
        current.push(link.disposalSiteId);
      }
      sites.set(link.wasteTypeId, current);
    }
    return sites;
  }

  private activeCatalogWhere(
    organizationId: string,
  ): Prisma.ItemTypeWhereInput {
    return {
      organizationId,
      active: true,
      deletedAt: null,
    };
  }

  private async loadWasteTypes(
    where: Prisma.ItemTypeWhereInput,
    domiciliary: boolean,
    sites: Map<string, string[]> = new Map(),
  ): Promise<ClientWasteType[]> {
    const parameters = await this.prisma.itemType.findMany({
      where,
      select: {
        id: true,
        code: true,
        name: true,
        wasteProfile: { select: WASTE_PROFILE_SELECT },
      },
      orderBy: { name: 'asc' },
    });
    return parameters
      .map((parameter) => ({
        id: parameter.id,
        code: parameter.code,
        name: parameter.name,
        hazardous: isHazardousWasteType(wasteFlags(parameter.wasteProfile)),
        ordinary: isOrdinaryWasteType(wasteFlags(parameter.wasteProfile)),
        disposalSiteIds: sites.get(parameter.id) ?? [],
      }))
      .filter((wasteType) => domiciliary || !wasteType.ordinary);
  }

  async describeRejection(
    organizationId: string,
    clientId: string,
    wasteTypeId: string,
  ): Promise<WasteTypeRejection> {
    const [client, wasteType] = await Promise.all([
      UUID_PATTERN.test(clientId)
        ? this.prisma.client.findFirst({
            where: { id: clientId, organizationId },
            select: {
              name: true,
              wasteProfile: { select: { domiciliary: true } },
            },
          })
        : null,
      UUID_PATTERN.test(wasteTypeId)
        ? this.prisma.itemType.findFirst({
            where: { id: wasteTypeId, organizationId },
            select: {
              name: true,
              wasteProfile: { select: WASTE_PROFILE_SELECT },
            },
          })
        : null,
    ]);
    return {
      clientName: client?.name ?? 'seleccionado',
      wasteTypeName: wasteType?.name ?? 'seleccionado',
      blockedAsOrdinary:
        !!client &&
        !client.wasteProfile?.domiciliary &&
        !!wasteType &&
        isOrdinaryWasteType(wasteFlags(wasteType.wasteProfile)),
    };
  }
}
