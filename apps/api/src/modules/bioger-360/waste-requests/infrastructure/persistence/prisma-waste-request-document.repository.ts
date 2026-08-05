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
    return this.prisma.wasteRequestDocument.create({ data });
  }

  findByWasteRequest(wasteRequestId: string) {
    return this.prisma.wasteRequestDocument.findMany({
      where: { wasteRequestId },
      orderBy: { uploadedAt: 'asc' },
    });
  }

  findById(id: string) {
    return this.prisma.wasteRequestDocument.findUnique({ where: { id } });
  }
}
