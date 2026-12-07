import { ForbiddenException, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import {
  parkEntryTypeOf,
  sortParkEntryTypes,
  type ClientWeighingReport,
  type ClientWeighingReportQuery,
  type ClientWeighingReportRow,
  type ClientWeighingReportStatus,
  type DisposalTripStatus,
} from '@repo/shared';
import { PrismaService } from '../../../platform/prisma/prisma.service';
import {
  WITH_ENTRY_WASTE,
  withEntryWaste,
} from '../../../../lib/weighing-entry-waste';

function toNumber(value: Prisma.Decimal | null | undefined): number | null {
  return value === null || value === undefined ? null : Number(value);
}

function roundKg(value: number): number {
  return Math.round(value * 100) / 100;
}

function distinct<T>(values: T[]): T[] {
  return [...new Set(values)];
}

function reportStatus(
  tripStatus: DisposalTripStatus,
  netWeight: number | null,
  dateReviewNeeded: boolean,
  observations: string | null,
): ClientWeighingReportStatus {
  if (tripStatus !== 'FINALIZADO') return 'PENDIENTE';
  if (netWeight === null || dateReviewNeeded || observations) {
    return 'CON_NOVEDAD';
  }
  return 'COMPLETO';
}

function toOptions(map: Map<string, string>) {
  return [...map]
    .map(([id, name]) => ({ id, name }))
    .sort((a, b) => a.name.localeCompare(b.name, 'es'));
}

@Injectable()
export class ClientPortalReportsService {
  constructor(private readonly prisma: PrismaService) {}

  private async requireClient(userId: string, organizationId: string) {
    const account = await this.prisma.clientPortalAccount.findFirst({
      where: { userId, organizationId, client: { deletedAt: null } },
      select: { client: { select: { id: true, name: true } } },
    });
    if (!account) {
      throw new ForbiddenException(
        'No tienes acceso al portal de esta organización.',
      );
    }
    return account.client;
  }

  async weighings(
    userId: string,
    organizationId: string,
    query: ClientWeighingReportQuery,
  ): Promise<ClientWeighingReport> {
    const client = await this.requireClient(userId, organizationId);
    const [entries, tariffs, generatorLinks] = await Promise.all([
      this.prisma.weighingEntry
        .findMany({
          where: {
            organizationId,
            clientId: client.id,
            trip: {
              serviceDate: {
                gte: new Date(`${query.from}T00:00:00.000Z`),
                lte: new Date(`${query.to}T00:00:00.000Z`),
              },
            },
          },
          select: {
            id: true,
            ...WITH_ENTRY_WASTE,
            wasteTypeId: true,
            wasteType: { select: { name: true } },
            declaredKg: true,
            allocatedNetWeight: true,
            scheduledService: {
              select: { sourceType: true, isClientDelivery: true },
            },
            trip: {
              select: {
                id: true,
                ticketNumber: true,
                serviceDate: true,
                entryAt: true,
                exitAt: true,
                plate: true,
                driver: { select: { name: true } },
                status: true,
                entryWeight: true,
                exitWeight: true,
                tareWeight: true,
                netWeight: true,
                netWeightMethod: true,
                observations: true,
                dateReviewNeeded: true,
                _count: { select: { entries: true } },
              },
            },
          },
          orderBy: [{ trip: { serviceDate: 'desc' } }, { createdAt: 'desc' }],
        })
        .then((rows) => rows.map(withEntryWaste)),
      this.prisma.clientTariff.findMany({
        where: {
          clientId: client.id,
          tariff: { organizationId, basis: 'ITEM_UNIT' },
        },
        select: {
          tariff: {
            select: { itemType: { select: { id: true, name: true } } },
          },
        },
      }),
      this.prisma.clientParty.findMany({
        where: {
          clientId: client.id,
          generador: { organizationId, role: 'GENERATOR' },
        },
        select: { generador: { select: { id: true, name: true } } },
      }),
    ]);

    const treatmentIds = [
      ...new Set(entries.map((entry) => entry.treatmentId)),
    ];
    const treatments =
      treatmentIds.length > 0
        ? await this.prisma.wasteTreatment.findMany({
            where: { organizationId, id: { in: treatmentIds } },
            select: { id: true, name: true },
          })
        : [];
    const treatmentName = new Map(
      treatments.map((item) => [item.id, item.name]),
    );

    const entriesByTrip = new Map<string, typeof entries>();
    for (const entry of entries) {
      const group = entriesByTrip.get(entry.trip.id);
      if (group) group.push(entry);
      else entriesByTrip.set(entry.trip.id, [entry]);
    }

    const rows: ClientWeighingReportRow[] = [...entriesByTrip.values()].map(
      (group) => {
        const trip = group[0].trip;
        const allocated = group.map((entry) =>
          toNumber(entry.allocatedNetWeight),
        );
        const netWeight = allocated.every((value) => value !== null)
          ? roundKg(
              allocated.reduce<number>((sum, value) => sum + (value ?? 0), 0),
            )
          : trip._count.entries === group.length
            ? toNumber(trip.netWeight)
            : null;
        const declared = group.map((entry) => toNumber(entry.declaredKg));
        const requestedKg = declared.every((value) => value !== null)
          ? roundKg(
              declared.reduce<number>((sum, value) => sum + (value ?? 0), 0),
            )
          : null;
        const observations = trip.observations?.trim() || null;
        const entryTypes = sortParkEntryTypes([
          ...new Set(
            group.map((entry) => parkEntryTypeOf(entry.scheduledService)),
          ),
        ]);
        return {
          id: trip.id,
          tripId: trip.id,
          ticketNumber: trip.ticketNumber,
          serviceDate: trip.serviceDate.toISOString().slice(0, 10),
          entryAt: trip.entryAt?.toISOString() ?? null,
          exitAt: trip.exitAt?.toISOString() ?? null,
          clientName: client.name,
          plate: trip.plate,
          entryType: entryTypes[0],
          driverName: trip.driver?.name ?? null,
          generatorIds: distinct(
            group.flatMap((entry) =>
              entry.generatorId ? [entry.generatorId] : [],
            ),
          ),
          generatorName: distinct(
            group.map((entry) => entry.generatorName),
          ).join(', '),
          wasteTypeIds: distinct(group.map((entry) => entry.wasteTypeId)),
          wasteTypeName: distinct(
            group.map((entry) => entry.wasteType.name),
          ).join(', '),
          treatmentName:
            distinct(
              group.flatMap((entry) => {
                const name = treatmentName.get(entry.treatmentId);
                return name ? [name] : [];
              }),
            ).join(', ') || null,
          requestedKg,
          fullWeight: toNumber(trip.entryWeight),
          emptyWeight: toNumber(trip.exitWeight) ?? toNumber(trip.tareWeight),
          netWeight,
          netWeightMethod: trip.netWeightMethod,
          sharedTrip: trip._count.entries > group.length,
          differenceKg:
            netWeight !== null && requestedKg !== null
              ? Math.round((netWeight - requestedKg) * 100) / 100
              : null,
          observations,
          tripStatus: trip.status,
          status: reportStatus(
            trip.status,
            netWeight,
            trip.dateReviewNeeded,
            observations,
          ),
        };
      },
    );

    return {
      rows,
      wasteTypes: toOptions(
        new Map(
          tariffs.flatMap(({ tariff: { itemType } }) =>
            itemType ? [[itemType.id, itemType.name] as const] : [],
          ),
        ),
      ),
      generators: toOptions(
        new Map(
          generatorLinks.map(({ generador }) => [generador.id, generador.name]),
        ),
      ),
      plates: [...new Set(rows.map((row) => row.plate))].sort(),
    };
  }
}
