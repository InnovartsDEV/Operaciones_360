import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../platform/prisma/prisma.service';
import {
  CreateWasteRequestDocument,
  WasteRequestDocumentRepositoryPort,
} from '../../domain/ports/waste-request-document.repository.port';

@Injectable()
export class PrismaWasteRequestDocumentRepository implements WasteRequestDocumentRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  create(data: CreateWasteRequestDocument) {
    return this.prisma.orderDocument.create({
      data: {
        wasteRequestId: data.wasteRequestId ?? null,
        draftId: data.draftId ?? null,
        documentKind: data.documentKind,
        originalName: data.originalName,
        storagePath: data.storagePath,
        mimeType: data.mimeType,
        sizeBytes: data.sizeBytes,
        externalDocumentId: data.externalDocumentId ?? null,
        templateCode: data.templateCode ?? null,
      },
    });
  }

  findByWasteRequest(wasteRequestId: string) {
    return this.prisma.orderDocument.findMany({
      where: { wasteRequestId },
      orderBy: { uploadedAt: 'asc' },
    });
  }

  findByWasteRequestIds(wasteRequestIds: string[]) {
    if (wasteRequestIds.length === 0) return Promise.resolve([]);
    return this.prisma.orderDocument.findMany({
      where: { wasteRequestId: { in: wasteRequestIds } },
      orderBy: { uploadedAt: 'asc' },
    });
  }

  findByDraft(draftId: string) {
    return this.prisma.orderDocument.findMany({
      where: { draftId },
      orderBy: { uploadedAt: 'asc' },
    });
  }

  findById(id: string) {
    return this.prisma.orderDocument.findUnique({ where: { id } });
  }

  async delete(id: string) {
    await this.prisma.orderDocument.delete({ where: { id } });
  }

  async reparentDraftToRequest(draftId: string, wasteRequestId: string) {
    await this.prisma.orderDocument.updateMany({
      where: { draftId },
      data: { wasteRequestId, draftId: null },
    });
  }
}
