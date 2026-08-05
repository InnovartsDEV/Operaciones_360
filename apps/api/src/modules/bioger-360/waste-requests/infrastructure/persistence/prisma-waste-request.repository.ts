import { Injectable } from '@nestjs/common';
import type {
  Prisma,
  WasteRequest as PrismaWasteRequest,
} from '@prisma/client';
import { PrismaService } from '../../../../prisma/prisma.service';
import { WasteRequest } from '../../domain/entities/waste-request.entity';
import {
  WasteRequestListQuery,
  WasteRequestPage,
  WasteRequestRepositoryPort,
  WasteRequestToCreate,
} from '../../domain/ports/waste-request.repository.port';

function toWasteRequest(row: PrismaWasteRequest): WasteRequest {
  return {
    ...row,
    approximateQuantity: row.approximateQuantity.toNumber(),
  };
}

@Injectable()
export class PrismaWasteRequestRepository implements WasteRequestRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async create(
    organizationId: string,
    data: WasteRequestToCreate,
  ): Promise<WasteRequest> {
    const row = await this.prisma.wasteRequest.create({
      data: {
        organizationId,
        folio: data.folio,
        channel: data.channel,
        status: data.status,
        requesterDocumentTypeId: data.requesterDocumentTypeId,
        requesterDocumentNumber: data.requesterDocumentNumber,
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
        creditStudyAuthorized: data.creditStudyAuthorized,
        clientId: data.clientId,
        carteraHasOverdue: data.carteraHasOverdue,
        carteraCheckedAt: data.carteraCheckedAt,
      },
    });
    return toWasteRequest(row);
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
}
