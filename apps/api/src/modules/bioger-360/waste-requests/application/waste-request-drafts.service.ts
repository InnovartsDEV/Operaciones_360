import { randomBytes } from 'crypto';
import { unlink } from 'fs/promises';
import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  normalizeDocumentNumber,
  type WasteRequestDraftCreated,
} from '@repo/shared';
import { PrismaService } from '../../../prisma/prisma.service';
import { FileStorageService } from '../../../../common/storage/file-storage.service';
import {
  WASTE_REQUEST_DOCUMENT_REPOSITORY,
  type WasteRequestDocumentRepositoryPort,
} from '../domain/ports/waste-request-document.repository.port';

const DRAFT_TTL_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class WasteRequestDraftsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly fileStorage: FileStorageService,
    @Inject(WASTE_REQUEST_DOCUMENT_REPOSITORY)
    private readonly documentRepository: WasteRequestDocumentRepositoryPort,
  ) {}

  async create(
    organizationId: string,
    channel: 'PUBLIC' | 'INTERNAL',
    documentNumber: string,
  ): Promise<WasteRequestDraftCreated> {
    await this.sweepExpired();

    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + DRAFT_TTL_MS);
    const draft = await this.prisma.wasteRequestDraft.create({
      data: {
        organizationId,
        channel,
        documentNumber: normalizeDocumentNumber(documentNumber),
        token,
        expiresAt,
      },
    });
    return {
      id: draft.id,
      token: draft.token,
      expiresAt: draft.expiresAt.toISOString(),
    };
  }

  async requireUsable(
    draftId: string,
    organizationId: string,
    channel: 'PUBLIC' | 'INTERNAL',
    token?: string | null,
  ) {
    const draft = await this.prisma.wasteRequestDraft.findUnique({
      where: { id: draftId },
    });
    if (!draft || draft.organizationId !== organizationId) {
      throw new NotFoundException('Borrador no encontrado.');
    }
    if (draft.channel !== channel) {
      throw new ForbiddenException('Canal de borrador no coincide.');
    }
    if (draft.consumedAt) {
      throw new BadRequestException('Este borrador ya fue utilizado.');
    }
    if (draft.expiresAt.getTime() < Date.now()) {
      throw new BadRequestException('El borrador ha expirado.');
    }
    // Public channel always requires the token; internal may omit it (session).
    if (channel === 'PUBLIC') {
      if (!token || token !== draft.token) {
        throw new ForbiddenException('Token de borrador inválido.');
      }
    } else if (token && token !== draft.token) {
      throw new ForbiddenException('Token de borrador inválido.');
    }
    return draft;
  }

  async listDocuments(
    draftId: string,
    organizationId: string,
    channel: 'PUBLIC' | 'INTERNAL',
    token?: string | null,
  ) {
    await this.requireUsable(draftId, organizationId, channel, token);
    return this.documentRepository.findByDraft(draftId);
  }

  async deleteDocument(
    draftId: string,
    documentId: string,
    organizationId: string,
    channel: 'PUBLIC' | 'INTERNAL',
    token?: string | null,
  ) {
    await this.requireUsable(draftId, organizationId, channel, token);
    const document = await this.documentRepository.findById(documentId);
    if (!document || document.draftId !== draftId) {
      throw new NotFoundException('Document not found');
    }
    await this.documentRepository.delete(documentId);
    await unlink(this.fileStorage.resolvePath(document.storagePath)).catch(
      () => undefined,
    );
  }

  // Opportunistic sweep — called on draft creation so abandoned drafts and
  // their files don't pile up without a separate cron.
  async sweepExpired() {
    const expired = await this.prisma.wasteRequestDraft.findMany({
      where: {
        expiresAt: { lt: new Date() },
        consumedAt: null,
      },
      include: { documents: true },
      take: 50,
    });
    for (const draft of expired) {
      for (const doc of draft.documents) {
        await unlink(this.fileStorage.resolvePath(doc.storagePath)).catch(
          () => undefined,
        );
      }
      await this.prisma.wasteRequestDraft.delete({ where: { id: draft.id } });
    }
  }
}
