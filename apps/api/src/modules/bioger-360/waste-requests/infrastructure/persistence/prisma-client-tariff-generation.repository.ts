import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { TariffGenerationPending } from '@repo/shared';
import { PrismaService } from '../../../../platform/prisma/prisma.service';
import type {
  ClientTariffGeneration,
  ClientTariffVersion,
} from '../../domain/entities/client-tariff-generation.entity';
import type {
  ClientTariffGenerationRepositoryPort,
  ClientTariffGenerationToCreate,
  ClientTariffVersionToCreate,
  SavedClientTariffGeneration,
} from '../../domain/ports/client-tariff-generation.repository.port';

const DAY_MS = 24 * 60 * 60 * 1000;

const versionInclude = { tariff: { select: { basis: true } } } as const;

type GenerationRow = Prisma.ClientTariffGenerationGetPayload<object>;
type VersionRow = Prisma.ClientTariffVersionGetPayload<{
  include: typeof versionInclude;
}>;

function decimalOrNull(value: Prisma.Decimal | null): number | null {
  return value === null ? null : value.toNumber();
}

function toGeneration(row: GenerationRow): ClientTariffGeneration {
  return {
    id: row.id,
    organizationId: row.organizationId,
    clientId: row.clientId,
    wasteRequestId: row.orderId,
    folio: row.folio,
    cotizacionDocumentId: row.quoteDocumentId,
    contratoDocumentId: row.contractDocumentId,
    contratoFirmadoDocumentId: row.signedContractDocumentId,
    contractStartDate: row.contractStartDate,
    contractEndDate: row.contractEndDate,
    status: row.status,
    pendientes: row.pendingItems as TariffGenerationPending[],
    source: row.source as ClientTariffGeneration['source'],
    actorUserId: row.actorUserId,
    createdAt: row.createdAt,
  };
}

function toVersion(row: VersionRow): ClientTariffVersion {
  const waste = row.tariff.basis === 'ITEM_UNIT';
  return {
    id: row.id,
    generacionId: row.generationId,
    organizationId: row.organizationId,
    clientId: row.clientId,
    tipo: waste ? 'RESIDUO' : 'VEHICULO',
    tarifaResiduoId: waste ? row.tariffId : null,
    tarifaVehiculoId: waste ? null : row.tariffId,
    clienteTarifaResiduoId: waste ? row.clientTariffId : null,
    clienteTarifaVehiculoId: waste ? null : row.clientTariffId,
    wasteTypeId: row.itemTypeId,
    tratamientoId: row.treatmentId,
    measurementUnitId: row.measurementUnitId,
    vehicleTypeId: row.vehicleTypeId,
    valorLista: decimalOrNull(row.listValue),
    valorNegociado: decimalOrNull(row.negotiatedValue),
    valorAcordado: row.agreedValue.toNumber(),
    validFrom: row.validFrom,
    validUntil: row.validUntil,
    supersededAt: row.supersededAt,
    supersededById: row.supersededById,
    createdAt: row.createdAt,
  };
}

function versionTariffId(version: ClientTariffVersionToCreate): string {
  const tariffId =
    version.tipo === 'RESIDUO'
      ? version.tarifaResiduoId
      : version.tarifaVehiculoId;
  if (!tariffId) {
    throw new Error(`Versión de tarifa ${version.tipo} sin tarifa.`);
  }
  return tariffId;
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code: string }).code === 'P2002'
  );
}

@Injectable()
export class PrismaClientTariffGenerationRepository implements ClientTariffGenerationRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async findByWasteRequest(
    wasteRequestId: string,
  ): Promise<SavedClientTariffGeneration | null> {
    const row = await this.prisma.clientTariffGeneration.findUnique({
      where: { orderId: wasteRequestId },
      include: {
        versions: { include: versionInclude, orderBy: { createdAt: 'asc' } },
      },
    });
    if (!row) return null;
    return {
      generation: toGeneration(row),
      versions: row.versions.map(toVersion),
      created: false,
    };
  }

  async create(
    generation: ClientTariffGenerationToCreate,
    versions: ClientTariffVersionToCreate[],
  ): Promise<SavedClientTariffGeneration> {
    const existing = await this.findByWasteRequest(generation.wasteRequestId);
    if (existing) return existing;
    try {
      return await this.prisma.$transaction(async (tx) => {
        const header = await tx.clientTariffGeneration.create({
          data: {
            organizationId: generation.organizationId,
            clientId: generation.clientId,
            orderId: generation.wasteRequestId,
            folio: generation.folio,
            quoteDocumentId: generation.cotizacionDocumentId,
            contractDocumentId: generation.contratoDocumentId,
            signedContractDocumentId: generation.contratoFirmadoDocumentId,
            contractStartDate: generation.contractStartDate,
            contractEndDate: generation.contractEndDate,
            status: generation.status,
            pendingItems: generation.pendientes as Prisma.InputJsonValue,
            source: generation.source,
            actorUserId: generation.actorUserId,
          },
        });
        const saved: VersionRow[] = [];
        for (const version of versions) {
          saved.push(await this.insertVersion(tx, header, version, new Date()));
        }
        return {
          generation: toGeneration(header),
          versions: saved.map(toVersion),
          created: true,
        };
      });
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
      const raced = await this.findByWasteRequest(generation.wasteRequestId);
      if (!raced) throw error;
      return raced;
    }
  }

  private async insertVersion(
    tx: Prisma.TransactionClient,
    header: GenerationRow,
    version: ClientTariffVersionToCreate,
    now: Date,
  ): Promise<VersionRow> {
    const tariffId = versionTariffId(version);
    const inserted = await tx.clientTariffVersion.create({
      data: {
        generationId: header.id,
        organizationId: header.organizationId,
        clientId: header.clientId,
        tariffId,
        clientTariffId:
          version.tipo === 'RESIDUO'
            ? version.clienteTarifaResiduoId
            : version.clienteTarifaVehiculoId,
        itemTypeId: version.wasteTypeId,
        treatmentId: version.tratamientoId,
        measurementUnitId: version.measurementUnitId,
        vehicleTypeId: version.vehicleTypeId,
        listValue: version.valorLista,
        negotiatedValue: version.valorNegociado,
        agreedValue: version.valorAcordado,
        validFrom: version.validFrom,
        validUntil: version.validUntil,
      },
      include: versionInclude,
    });
    await tx.clientTariffVersion.updateMany({
      where: {
        id: { not: inserted.id },
        clientId: header.clientId,
        tariffId,
        supersededAt: null,
        OR: [{ validUntil: null }, { validUntil: { gte: version.validFrom } }],
      },
      data: {
        supersededAt: now,
        supersededById: inserted.id,
        validUntil: new Date(version.validFrom.getTime() - DAY_MS),
      },
    });
    return inserted;
  }
}
