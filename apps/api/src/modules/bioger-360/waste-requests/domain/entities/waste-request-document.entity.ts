export interface WasteRequestDocument {
  id: string;
  wasteRequestId: string | null;
  draftId: string | null;
  documentKind: string;
  originalName: string;
  storagePath: string;
  mimeType: string;
  sizeBytes: number;
  uploadedAt: Date;
}
