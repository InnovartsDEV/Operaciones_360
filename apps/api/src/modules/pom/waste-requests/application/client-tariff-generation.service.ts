import { Inject, Injectable, Optional } from '@nestjs/common';
import {
  CONTRACT_DOCUMENT_CODE,
  QUOTE_DOCUMENT_CODE,
  SIGNED_CONTRACT_DOCUMENT_CODE,
  TARIFF_GENERATION_PENDING_MESSAGE,
  type TariffGenerationPending,
} from '@repo/shared';
import { PrismaService } from '../../../platform/prisma/prisma.service';
import { bogotaTodayDate } from '../../../../common/date/bogota-date';
import { asItemUnit } from '../../../../lib/tariff-rows';
import {
  TARIFF_EXTENSION,
  type TariffExtensionPort,
} from '../../../tms/tariffs/domain/ports/tariff-extension.port';
import { NEUTRAL_TARIFF_EXTENSION } from '../../../tms/tariffs/domain/neutral-tariff-extension';

const TARIFF_SELECT = {
  id: true,
  itemTypeId: true,
  measurementUnitId: true,
} as const;
import type { WasteRequest } from '../domain/entities/waste-request.entity';
import type { WasteRequestDocument } from '../domain/entities/waste-request-document.entity';
import {
  validateTariffGeneration,
  type TariffGenerationResiduo,
} from '../domain/tariff-generation';
import {
  CLIENT_TARIFF_GENERATION_REPOSITORY,
  type ClientTariffGenerationRepositoryPort,
  type ClientTariffVersionToCreate,
  type SavedClientTariffGeneration,
} from '../domain/ports/client-tariff-generation.repository.port';
import {
  WASTE_REQUEST_DOCUMENT_REPOSITORY,
  type WasteRequestDocumentRepositoryPort,
} from '../domain/ports/waste-request-document.repository.port';

function lastOf(
  documents: WasteRequestDocument[],
  kind: string,
  generated: boolean,
): WasteRequestDocument | null {
  const matches = documents.filter(
    (doc) =>
      doc.documentKind === kind && (!generated || doc.templateCode !== null),
  );
  return matches.at(-1) ?? null;
}

function hasValidRange(start: Date | null, end: Date | null): boolean {
  return !!start && !!end && end.getTime() >= start.getTime();
}

@Injectable()
export class ClientTariffGenerationService {
  constructor(
    @Inject(CLIENT_TARIFF_GENERATION_REPOSITORY)
    private readonly repository: ClientTariffGenerationRepositoryPort,
    @Inject(WASTE_REQUEST_DOCUMENT_REPOSITORY)
    private readonly documentRepository: WasteRequestDocumentRepositoryPort,
    private readonly prisma: PrismaService,
    @Optional()
    @Inject(TARIFF_EXTENSION)
    tariffExtension?: TariffExtensionPort,
  ) {
    this.tariffExtension = tariffExtension ?? NEUTRAL_TARIFF_EXTENSION;
  }

  private readonly tariffExtension: TariffExtensionPort;

  async registerFromAcceptance(
    wasteRequest: WasteRequest,
    actorUserId: string | null,
  ): Promise<SavedClientTariffGeneration> {
    const existing = await this.repository.findByWasteRequest(wasteRequest.id);
    if (existing) return existing;

    const documents = await this.documentRepository.findByWasteRequest(
      wasteRequest.id,
    );
    const cotizacion = lastOf(documents, QUOTE_DOCUMENT_CODE, true);
    const contrato = lastOf(documents, CONTRACT_DOCUMENT_CODE, true);
    const contratoFirmado = lastOf(
      documents,
      SIGNED_CONTRACT_DOCUMENT_CODE,
      false,
    );

    const result = validateTariffGeneration(wasteRequest, {
      mode: 'acceptance',
      hasCotizacion: !!cotizacion,
      hasContrato: !!contrato,
      hasContratoFirmado: !!contratoFirmado,
      contractStartDate: wasteRequest.contractStartDate,
      contractEndDate: wasteRequest.contractEndDate,
    });

    const validRange = hasValidRange(
      wasteRequest.contractStartDate,
      wasteRequest.contractEndDate,
    );
    const validFrom =
      validRange && wasteRequest.contractStartDate
        ? wasteRequest.contractStartDate
        : bogotaTodayDate();
    const validUntil = validRange ? wasteRequest.contractEndDate : null;

    const pendientes = [...result.pendientes];
    const versions = [
      ...(await this.residuoVersions(
        wasteRequest.clientId,
        result.residuos,
        validFrom,
        validUntil,
        pendientes,
      )),
      ...(await this.vehiculoVersion(
        wasteRequest.clientId,
        result.vehiculo,
        validFrom,
        validUntil,
        pendientes,
      )),
    ];

    return this.repository.create(
      {
        organizationId: wasteRequest.organizationId,
        clientId: wasteRequest.clientId,
        wasteRequestId: wasteRequest.id,
        folio: wasteRequest.folio,
        cotizacionDocumentId: cotizacion?.id ?? null,
        contratoDocumentId: contrato?.id ?? null,
        contratoFirmadoDocumentId: contratoFirmado?.id ?? null,
        contractStartDate: wasteRequest.contractStartDate,
        contractEndDate: wasteRequest.contractEndDate,
        status: pendientes.length > 0 ? 'PENDIENTE_REVISION' : 'GENERADA',
        pendientes,
        source: 'PORTAL_ACEPTACION',
        actorUserId,
      },
      versions,
    );
  }

  private async residuoVersions(
    clientId: string,
    residuos: TariffGenerationResiduo[],
    validFrom: Date,
    validUntil: Date | null,
    pendientes: TariffGenerationPending[],
  ): Promise<ClientTariffVersionToCreate[]> {
    if (residuos.length === 0) return [];
    const ids = residuos.map((r) => r.tarifaResiduoId);
    const [tariffs, assignments] = await Promise.all([
      this.prisma.tariff
        .findMany({
          where: { id: { in: ids }, basis: 'ITEM_UNIT' },
          select: {
            ...TARIFF_SELECT,
            ...this.tariffExtension.treatmentSelect,
          } as typeof TARIFF_SELECT,
        })
        .then((rows) =>
          rows.map((row) =>
            asItemUnit(row, this.tariffExtension.treatmentIdOf(row)),
          ),
        ),
      this.prisma.clientTariff.findMany({
        where: {
          clientId,
          tariffId: { in: ids },
          tariff: { basis: 'ITEM_UNIT' },
        },
        select: { id: true, tariffId: true },
      }),
    ]);
    const versions: ClientTariffVersionToCreate[] = [];
    for (const residuo of residuos) {
      const tariff = tariffs.find((t) => t.id === residuo.tarifaResiduoId);
      if (!tariff) {
        for (const itemId of residuo.itemIds) {
          pendientes.push({
            code: 'ITEM_SIN_TARIFA',
            itemId,
            message: TARIFF_GENERATION_PENDING_MESSAGE.ITEM_SIN_TARIFA,
          });
        }
        continue;
      }
      versions.push({
        tipo: 'RESIDUO',
        tarifaResiduoId: tariff.id,
        tarifaVehiculoId: null,
        clienteTarifaResiduoId:
          assignments.find((a) => a.tariffId === tariff.id)?.id ?? null,
        clienteTarifaVehiculoId: null,
        wasteTypeId: tariff.wasteTypeId,
        tratamientoId: tariff.tratamientoId,
        measurementUnitId: tariff.measurementUnitId,
        vehicleTypeId: null,
        valorLista: residuo.valorLista,
        valorNegociado: residuo.valorNegociado,
        valorAcordado: residuo.valorAcordado,
        validFrom,
        validUntil,
      });
    }
    return versions;
  }

  private async vehiculoVersion(
    clientId: string,
    vehiculo: ReturnType<typeof validateTariffGeneration>['vehiculo'],
    validFrom: Date,
    validUntil: Date | null,
    pendientes: TariffGenerationPending[],
  ): Promise<ClientTariffVersionToCreate[]> {
    if (!vehiculo) return [];
    const [tariff, assignment] = await Promise.all([
      this.prisma.tariff.findUnique({
        where: { id: vehiculo.tarifaVehiculoId, basis: 'VEHICLE_TYPE' },
        select: { id: true, vehicleTypeId: true },
      }),
      this.prisma.clientTariff.findFirst({
        where: {
          clientId,
          tariffId: vehiculo.tarifaVehiculoId,
          tariff: { basis: 'VEHICLE_TYPE' },
        },
        select: { id: true },
      }),
    ]);
    if (!tariff) {
      pendientes.push({
        code: 'TRANSPORTE_SIN_TARIFA',
        itemId: null,
        message: TARIFF_GENERATION_PENDING_MESSAGE.TRANSPORTE_SIN_TARIFA,
      });
      return [];
    }
    return [
      {
        tipo: 'VEHICULO',
        tarifaResiduoId: null,
        tarifaVehiculoId: tariff.id,
        clienteTarifaResiduoId: null,
        clienteTarifaVehiculoId: assignment?.id ?? null,
        wasteTypeId: null,
        tratamientoId: null,
        measurementUnitId: null,
        vehicleTypeId: tariff.vehicleTypeId,
        valorLista: vehiculo.valorLista,
        valorNegociado: vehiculo.valorNegociado,
        valorAcordado: vehiculo.valorAcordado,
        validFrom,
        validUntil,
      },
    ];
  }
}
