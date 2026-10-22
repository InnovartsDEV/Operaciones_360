export const TEMPLATE_ENGINE_PORT = Symbol('TEMPLATE_ENGINE_PORT');

export type TemplateEngineDocumentState =
  | 'PENDIENTE'
  | 'GENERADO'
  | 'ERROR'
  | 'ANULADO';

export type TemplateEngineTemplate = {
  id: string;
  versionNumber: number | null;
};

export type TemplateEngineRequestedDocument = {
  documentId: string;
  printedNumber: string | null;
  state: TemplateEngineDocumentState;
};

export type TemplateEngineDocumentStatus = TemplateEngineRequestedDocument & {
  error: string | null;
};

export type TemplateEnginePayloadField = {
  field: string;
  message: string;
};

export class TemplateEngineUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TemplateEngineUnavailableError';
  }
}

export class TemplateEnginePayloadError extends Error {
  constructor(
    message: string,
    readonly fields: TemplateEnginePayloadField[],
  ) {
    super(message);
    this.name = 'TemplateEnginePayloadError';
  }
}

export interface TemplateEnginePort {
  resolveByCode(code: string): Promise<TemplateEngineTemplate>;
  requestDocument(
    templateId: string,
    serieCode: string,
    payload: Record<string, unknown>,
  ): Promise<TemplateEngineRequestedDocument>;
  getDocumentStatus(documentId: string): Promise<TemplateEngineDocumentStatus>;
  downloadPdf(documentId: string): Promise<Buffer>;
}
