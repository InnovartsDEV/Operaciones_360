import type { WasteRequestDocument } from '../entities/waste-request-document.entity';

export const WASTE_REQUEST_DOCUMENT_REPOSITORY = Symbol(
  'WASTE_REQUEST_DOCUMENT_REPOSITORY',
);

export type CreateWasteRequestDocument = {
  wasteRequestId?: string | null;
  draftId?: string | null;
  documentKind: string;
  originalName: string;
  storagePath: string;
  mimeType: string;
  sizeBytes: number;
  externalDocumentId?: string | null;
  templateCode?: string | null;
};

export interface WasteRequestDocumentRepositoryPort {
  create(data: CreateWasteRequestDocument): Promise<WasteRequestDocument>;
  findByWasteRequest(wasteRequestId: string): Promise<WasteRequestDocument[]>;
  findByWasteRequestIds(
    wasteRequestIds: string[],
  ): Promise<WasteRequestDocument[]>;
  findByDraft(draftId: string): Promise<WasteRequestDocument[]>;
  findById(id: string): Promise<WasteRequestDocument | null>;
  delete(id: string): Promise<void>;
  reparentDraftToRequest(
    draftId: string,
    wasteRequestId: string,
  ): Promise<void>;
}
