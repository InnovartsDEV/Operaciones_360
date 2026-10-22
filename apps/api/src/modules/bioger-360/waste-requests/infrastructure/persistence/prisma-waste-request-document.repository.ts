import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../prisma/prisma.service';
import {
  CreateWasteRequestDocument,
  WasteRequestDocumentRepositoryPort,
} from '../../domain/ports/waste-request-document.repository.port';

@Injectable()
export class PrismaWasteRequestDocumentRepository implements WasteRequestDocumentRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  create(data: CreateWasteRequestDocument) {
    return this.prisma.wasteRequestDocument.create({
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
    return this.prisma.wasteRequestDocument.findMany({
      where: { wasteRequestId },
      orderBy: { uploadedAt: 'asc' },
    });
  }

  findByWasteRequestIds(wasteRequestIds: string[]) {
    if (wasteRequestIds.length === 0) return Promise.resolve([]);
    return this.prisma.wasteRequestDocument.findMany({
      where: { wasteRequestId: { in: wasteRequestIds } },
      orderBy: { uploadedAt: 'asc' },
    });
  }

  findByDraft(draftId: string) {
    return this.prisma.wasteRequestDocument.findMany({
      where: { draftId },
      orderBy: { uploadedAt: 'asc' },
    });
  }

  findById(id: string) {
    return this.prisma.wasteRequestDocument.findUnique({ where: { id } });
  }

  async delete(id: string) {
    await this.prisma.wasteRequestDocument.delete({ where: { id } });
  }

  async reparentDraftToRequest(draftId: string, wasteRequestId: string) {
    await this.prisma.wasteRequestDocument.updateMany({
      where: { draftId },
      data: { wasteRequestId, draftId: null },
    });
  }
}
