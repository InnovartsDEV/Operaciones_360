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

export type TemplateEngineNumbering = 'AUTOMATICO' | 'CONTRATO';

export type TemplateEngineContract = TemplateEngineTemplate & {
  numbering: TemplateEngineNumbering | null;
};

export type TemplateEngineListedTemplate = {
  id: string;
  code: string | null;
  name: string;
  publishedVersion: number | null;
};

export type TemplateEngineValidation = {
  valid: boolean;
  errors: TemplateEnginePayloadField[];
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

export class TemplateEngineAccessError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TemplateEngineAccessError';
  }
}

export interface TemplateEnginePort {
  listTemplates(apiKey: string): Promise<TemplateEngineListedTemplate[]>;
  getContract(
    apiKey: string,
    templateId: string,
  ): Promise<TemplateEngineContract>;
  validatePayload(
    apiKey: string,
    templateId: string,
    payload: Record<string, unknown>,
  ): Promise<TemplateEngineValidation>;
  requestDocument(
    apiKey: string,
    templateId: string,
    serieCode: string | null,
    payload: Record<string, unknown>,
  ): Promise<TemplateEngineRequestedDocument>;
  getDocumentStatus(
    apiKey: string,
    documentId: string,
  ): Promise<TemplateEngineDocumentStatus>;
  downloadPdf(apiKey: string, documentId: string): Promise<Buffer>;
}
