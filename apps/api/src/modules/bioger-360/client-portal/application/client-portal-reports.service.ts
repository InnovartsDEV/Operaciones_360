import { ForbiddenException, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import {
  parkEntryTypeOf,
  type ClientWeighingReport,
  type ClientWeighingReportQuery,
  type ClientWeighingReportRow,
  type ClientWeighingReportStatus,
  type DisposalTripStatus,
} from '@repo/shared';
import { PrismaService } from '../../../prisma/prisma.service';

function toNumber(value: Prisma.Decimal | null | undefined): number | null {
  return value === null || value === undefined ? null : Number(value);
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
      this.prisma.disposalTripEntry.findMany({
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
          generatorId: true,
          generatorName: true,
          wasteTypeId: true,
          wasteType: { select: { name: true } },
          treatmentId: true,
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
              observations: true,
              dateReviewNeeded: true,
              _count: { select: { entries: true } },
            },
          },
        },
        orderBy: [{ trip: { serviceDate: 'desc' } }, { createdAt: 'desc' }],
      }),
      this.prisma.clienteTarifaResiduo.findMany({
        where: { clientId: client.id, tarifaResiduo: { organizationId } },
        select: {
          tarifaResiduo: {
            select: { wasteType: { select: { id: true, name: true } } },
          },
        },
      }),
      this.prisma.clienteGenerador.findMany({
        where: { clientId: client.id, generador: { organizationId } },
        select: { generador: { select: { id: true, name: true } } },
      }),
    ]);

    const treatmentIds = [
      ...new Set(entries.map((entry) => entry.treatmentId)),
    ];
    const treatments =
      treatmentIds.length > 0
        ? await this.prisma.tratamiento.findMany({
            where: { organizationId, id: { in: treatmentIds } },
            select: { id: true, name: true },
          })
        : [];
    const treatmentName = new Map(
      treatments.map((item) => [item.id, item.name]),
    );

    const rows: ClientWeighingReportRow[] = entries.map((entry) => {
      const trip = entry.trip;
      const netWeight =
        toNumber(entry.allocatedNetWeight) ??
        (trip._count.entries === 1 ? toNumber(trip.netWeight) : null);
      const requestedKg = toNumber(entry.declaredKg);
      const observations = trip.observations?.trim() || null;
      return {
        id: entry.id,
        tripId: trip.id,
        ticketNumber: trip.ticketNumber,
        serviceDate: trip.serviceDate.toISOString().slice(0, 10),
        entryAt: trip.entryAt?.toISOString() ?? null,
        exitAt: trip.exitAt?.toISOString() ?? null,
        clientName: client.name,
        plate: trip.plate,
        entryType: parkEntryTypeOf(entry.scheduledService),
        driverName: trip.driver?.name ?? null,
        generatorId: entry.generatorId,
        generatorName: entry.generatorName,
        wasteTypeId: entry.wasteTypeId,
        wasteTypeName: entry.wasteType.name,
        treatmentName: treatmentName.get(entry.treatmentId) ?? null,
        requestedKg,
        fullWeight: toNumber(trip.entryWeight),
        emptyWeight: toNumber(trip.exitWeight) ?? toNumber(trip.tareWeight),
        netWeight,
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
    });

    return {
      rows,
      wasteTypes: toOptions(
        new Map(
          tariffs.map(({ tarifaResiduo }) => [
            tarifaResiduo.wasteType.id,
            tarifaResiduo.wasteType.name,
          ]),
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
