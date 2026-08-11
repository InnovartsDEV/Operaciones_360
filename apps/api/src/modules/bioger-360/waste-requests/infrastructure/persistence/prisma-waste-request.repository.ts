import { Injectable } from '@nestjs/common';
import type {
  Prisma,
  WasteRequest as PrismaWasteRequest,
} from '@prisma/client';
import { PrismaService } from '../../../../prisma/prisma.service';
import { FolioService } from '../../application/folio.service';
import { WasteRequest } from '../../domain/entities/waste-request.entity';
import {
  ClientPortalOwnership,
  WasteRequestListQuery,
  WasteRequestPage,
  WasteRequestRepositoryPort,
  WasteRequestStatusUpdate,
  WasteRequestToCreate,
} from '../../domain/ports/waste-request.repository.port';

const FOLIO_CREATE_RETRIES = 3;

function toWasteRequest(row: PrismaWasteRequest): WasteRequest {
  return {
    ...row,
    approximateQuantity: row.approximateQuantity.toNumber(),
    tariffValue: row.tariffValue === null ? null : row.tariffValue.toNumber(),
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
export class PrismaWasteRequestRepository implements WasteRequestRepositoryPort {
  constructor(
    private readonly prisma: PrismaService,
    private readonly folioService: FolioService,
  ) {}

  async create(
    organizationId: string,
    data: WasteRequestToCreate,
  ): Promise<WasteRequest> {
    let lastError: unknown;
    for (let attempt = 0; attempt < FOLIO_CREATE_RETRIES; attempt++) {
      try {
        const row = await this.prisma.$transaction(async (tx) => {
          const folio = await this.folioService.next(tx, organizationId);
          const created = await tx.wasteRequest.create({
            data: {
              organizationId,
              folio,
              channel: data.channel,
              status: data.status,
              requesterDocumentTypeId: data.requesterDocumentTypeId,
              requesterDocumentNumber: data.requesterDocumentNumber,
              requesterRut: data.requesterRut ?? null,
              requesterName: data.requesterName,
              requesterEmail: data.requesterEmail,
              requesterPhone: data.requesterPhone,
              isPublicUtility: data.isPublicUtility,
              nuapCode: data.nuapCode,
              wasteTypeId: data.wasteTypeId,
              approximateQuantity: data.approximateQuantity,
              measurementUnitId: data.measurementUnitId,
              requiresTransport: data.requiresTransport,
              vehicleTypeId: data.vehicleTypeId,
              pickupAddress: data.pickupAddress,
              pickupFrequencyId: data.pickupFrequencyId,
              observations: data.observations,
              dataProcessingAccepted: data.dataProcessingAccepted,
              paymentTerms: data.paymentTerms,
              creditStudyAuthorized: data.creditStudyAuthorized,
              clientId: data.clientId,
              tariffId: data.tariffId,
              tariffValue: data.tariffValue,
              carteraHasOverdue: data.carteraHasOverdue,
              carteraCheckedAt: data.carteraCheckedAt,
            },
          });

          if (data.draftId) {
            await tx.wasteRequestDocument.updateMany({
              where: { draftId: data.draftId },
              data: { wasteRequestId: created.id, draftId: null },
            });
            await tx.wasteRequestDraft.update({
              where: { id: data.draftId },
              data: { consumedAt: new Date() },
            });
          }

          return created;
        });
        return toWasteRequest(row);
      } catch (error) {
        lastError = error;
        if (!isUniqueViolation(error)) throw error;
      }
    }
    throw lastError;
  }

  async findAll(
    organizationId: string,
    query: WasteRequestListQuery,
  ): Promise<WasteRequestPage> {
    const where: Prisma.WasteRequestWhereInput = {
      organizationId,
      deletedAt: null,
      ...(query.status ? { status: query.status } : {}),
      ...(query.search
        ? {
            OR: [
              { folio: { contains: query.search, mode: 'insensitive' } },
              {
                requesterName: {
                  contains: query.search,
                  mode: 'insensitive',
                },
              },
            ],
          }
        : {}),
    };

    const [rows, total] = await Promise.all([
      this.prisma.wasteRequest.findMany({
        where,
        orderBy: { submittedAt: 'desc' },
        take: query.limit,
        skip: query.offset,
      }),
      this.prisma.wasteRequest.count({ where }),
    ]);

    return { items: rows.map(toWasteRequest), total };
  }

  async findById(id: string): Promise<WasteRequest | null> {
    const row = await this.prisma.wasteRequest.findUnique({
      where: { id, deletedAt: null },
    });
    return row ? toWasteRequest(row) : null;
  }

  async updateStatus(
    id: string,
    data: WasteRequestStatusUpdate,
  ): Promise<WasteRequest> {
    const row = await this.prisma.wasteRequest.update({
      where: { id },
      data: {
        status: data.status,
        statusReason: data.statusReason,
        statusChangedAt: data.statusChangedAt,
        statusChangedBy: data.statusChangedBy,
        ...(data.clientId !== undefined ? { clientId: data.clientId } : {}),
        ...(data.carteraHasOverdue !== undefined
          ? { carteraHasOverdue: data.carteraHasOverdue }
          : {}),
        ...(data.carteraCheckedAt !== undefined
          ? { carteraCheckedAt: data.carteraCheckedAt }
          : {}),
      },
    });
    return toWasteRequest(row);
  }

  async remove(id: string): Promise<WasteRequest> {
    const row = await this.prisma.wasteRequest.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
    return toWasteRequest(row);
  }

  async findForClientPortal(
    accounts: ClientPortalOwnership[],
  ): Promise<WasteRequest[]> {
    if (accounts.length === 0) return [];
    const rows = await this.prisma.wasteRequest.findMany({
      where: {
        deletedAt: null,
        status: { in: ['COTIZADA', 'ACEPTADA_CLIENTE', 'RECHAZADA_CLIENTE'] },
        OR: accounts.map((a) => ({
          organizationId: a.organizationId,
          clientId: a.clientId,
        })),
      },
      orderBy: { submittedAt: 'desc' },
    });
    return rows.map(toWasteRequest);
  }
}
