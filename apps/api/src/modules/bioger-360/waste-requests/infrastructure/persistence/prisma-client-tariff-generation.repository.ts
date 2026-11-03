import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { TariffGenerationPending } from '@repo/shared';
import { PrismaService } from '../../../../prisma/prisma.service';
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

type GenerationRow = Prisma.ClienteTarifaGeneracionGetPayload<object>;
type VersionRow = Prisma.ClienteTarifaVersionGetPayload<object>;

function decimalOrNull(value: Prisma.Decimal | null): number | null {
  return value === null ? null : value.toNumber();
}

function toGeneration(row: GenerationRow): ClientTariffGeneration {
  return {
    id: row.id,
    organizationId: row.organizationId,
    clientId: row.clientId,
    wasteRequestId: row.wasteRequestId,
    folio: row.folio,
    cotizacionDocumentId: row.cotizacionDocumentId,
    contratoDocumentId: row.contratoDocumentId,
    contratoFirmadoDocumentId: row.contratoFirmadoDocumentId,
    contractStartDate: row.contractStartDate,
    contractEndDate: row.contractEndDate,
    status: row.status,
    pendientes: row.pendientes as TariffGenerationPending[],
    source: row.source as ClientTariffGeneration['source'],
    actorUserId: row.actorUserId,
    createdAt: row.createdAt,
  };
}

function toVersion(row: VersionRow): ClientTariffVersion {
  return {
    id: row.id,
    generacionId: row.generacionId,
    organizationId: row.organizationId,
    clientId: row.clientId,
    tipo: row.tipo,
    tarifaResiduoId: row.tarifaResiduoId,
    tarifaVehiculoId: row.tarifaVehiculoId,
    clienteTarifaResiduoId: row.clienteTarifaResiduoId,
    clienteTarifaVehiculoId: row.clienteTarifaVehiculoId,
    wasteTypeId: row.wasteTypeId,
    tratamientoId: row.tratamientoId,
    measurementUnitId: row.measurementUnitId,
    vehicleTypeId: row.vehicleTypeId,
    valorLista: decimalOrNull(row.valorLista),
    valorNegociado: decimalOrNull(row.valorNegociado),
    valorAcordado: row.valorAcordado.toNumber(),
    validFrom: row.validFrom,
    validUntil: row.validUntil,
    supersededAt: row.supersededAt,
    supersededById: row.supersededById,
    createdAt: row.createdAt,
  };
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
    const row = await this.prisma.clienteTarifaGeneracion.findUnique({
      where: { wasteRequestId },
      include: { versiones: { orderBy: { createdAt: 'asc' } } },
    });
    if (!row) return null;
    return {
      generation: toGeneration(row),
      versions: row.versiones.map(toVersion),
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
        const header = await tx.clienteTarifaGeneracion.create({
          data: {
            ...generation,
            pendientes: generation.pendientes as Prisma.InputJsonValue,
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
    const inserted = await tx.clienteTarifaVersion.create({
      data: {
        ...version,
        generacionId: header.id,
        organizationId: header.organizationId,
        clientId: header.clientId,
      },
    });
    const sameTariff =
      version.tipo === 'RESIDUO'
        ? { tarifaResiduoId: version.tarifaResiduoId }
        : { tarifaVehiculoId: version.tarifaVehiculoId };
    await tx.clienteTarifaVersion.updateMany({
      where: {
        id: { not: inserted.id },
        clientId: header.clientId,
        tipo: version.tipo,
        ...sameTariff,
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
