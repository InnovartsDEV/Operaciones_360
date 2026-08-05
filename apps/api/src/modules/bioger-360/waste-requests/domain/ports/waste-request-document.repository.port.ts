import type { WasteRequestDocument } from '../entities/waste-request-document.entity';

export const WASTE_REQUEST_DOCUMENT_REPOSITORY = Symbol(
  'WASTE_REQUEST_DOCUMENT_REPOSITORY',
);

export type CreateWasteRequestDocument = {
  wasteRequestId: string;
  documentKind: string;
  originalName: string;
  storagePath: string;
  mimeType: string;
  sizeBytes: number;
};

export interface WasteRequestDocumentRepositoryPort {
  create(data: CreateWasteRequestDocument): Promise<WasteRequestDocument>;
  findByWasteRequest(wasteRequestId: string): Promise<WasteRequestDocument[]>;
  findById(id: string): Promise<WasteRequestDocument | null>;
}
