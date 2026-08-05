import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { WasteRequestStatus } from '@prisma/client';
import type { CreateWasteRequest } from '@repo/shared';
import {
  CARTERA_CHECK_PORT,
  type CarteraCheckPort,
} from '../domain/ports/cartera-check.port';
import {
  WASTE_REQUEST_REPOSITORY,
  type WasteRequestRepositoryPort,
} from '../domain/ports/waste-request.repository.port';
import { FolioService } from './folio.service';

const MAX_LIMIT = 100;
const DEFAULT_LIMIT = 20;

@Injectable()
export class WasteRequestsService {
  constructor(
    @Inject(WASTE_REQUEST_REPOSITORY)
    private readonly wasteRequestRepository: WasteRequestRepositoryPort,
    @Inject(CARTERA_CHECK_PORT)
    private readonly carteraCheckPort: CarteraCheckPort,
    private readonly folioService: FolioService,
  ) {}

  async create(
    organizationId: string,
    channel: 'PUBLIC' | 'INTERNAL',
    dto: CreateWasteRequest,
  ) {
    const cartera = await this.carteraCheckPort.check(
      organizationId,
      dto.requesterDocumentNumber,
    );
    const folio = await this.folioService.next(organizationId);
    const status = this.resolveStatus(
      dto.requiresTransport,
      cartera.hasOverdue,
    );

    return this.wasteRequestRepository.create(organizationId, {
      ...dto,
      folio,
      channel,
      status,
      clientId: cartera.clientId,
      carteraHasOverdue: cartera.found ? cartera.hasOverdue : null,
      carteraCheckedAt: new Date(),
    });
  }

  // RN-06 gana sobre RN-04: cartera vencida retiene la solicitud sin
  // importar si requiere transporte. Sin cartera vencida, RN-04 decide
  // según transporte.
  private resolveStatus(
    requiresTransport: boolean,
    hasOverdue: boolean,
  ): WasteRequestStatus {
    if (hasOverdue) return 'RETENIDA_CARTERA';
    return requiresTransport ? 'PROGRAMADA' : 'PENDIENTE';
  }

  findAll(
    organizationId: string,
    status?: WasteRequestStatus,
    search?: string,
    limit?: number,
    offset?: number,
  ) {
    return this.wasteRequestRepository.findAll(organizationId, {
      status,
      search,
      limit: Math.min(limit ?? DEFAULT_LIMIT, MAX_LIMIT),
      offset: offset ?? 0,
    });
  }

  async findOne(id: string, organizationId: string) {
    const wasteRequest = await this.wasteRequestRepository.findById(id);
    if (!wasteRequest || wasteRequest.organizationId !== organizationId) {
      throw new NotFoundException('Waste request not found');
    }
    return wasteRequest;
  }
}
