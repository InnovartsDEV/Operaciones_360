export interface WasteRequestDocument {
  id: string;
  wasteRequestId: string;
  documentKind: string;
  originalName: string;
  storagePath: string;
  mimeType: string;
  sizeBytes: number;
  uploadedAt: Date;
}
