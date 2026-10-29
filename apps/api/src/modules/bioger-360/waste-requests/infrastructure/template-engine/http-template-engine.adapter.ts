import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  TemplateEnginePayloadError,
  TemplateEngineUnavailableError,
  type TemplateEngineDocumentState,
  type TemplateEngineDocumentStatus,
  type TemplateEnginePayloadField,
  type TemplateEnginePort,
  type TemplateEngineRequestedDocument,
  type TemplateEngineTemplate,
} from '../../domain/ports/template-engine.port';

const DEFAULT_TIMEOUT_MS = 15000;
const UNAVAILABLE_MESSAGE =
  'El servicio de generación de documentos no está disponible en este momento. Intenta de nuevo en unos minutos.';

type Envelope<T> = {
  success?: boolean;
  message?: string;
  data?: T;
  error?: string | string[];
};

type RawFieldError = { campo?: string; mensaje?: string };

type RawRequestedDocument = {
  documentoId?: string;
  consecutivoImpreso?: string | null;
  estado?: TemplateEngineDocumentState;
  error?: string | null;
};

@Injectable()
export class HttpTemplateEngineAdapter implements TemplateEnginePort {
  constructor(private readonly config: ConfigService) {}

  private get baseUrl(): string {
    const url = this.config.get<string>('TEMPLATE_ENGINE_URL');
    if (!url) {
      throw new TemplateEngineUnavailableError(UNAVAILABLE_MESSAGE);
    }
    return url.replace(/\/+$/, '');
  }

  private get apiKey(): string {
    const key = this.config.get<string>('TEMPLATE_ENGINE_API_KEY');
    if (!key) {
      throw new TemplateEngineUnavailableError(UNAVAILABLE_MESSAGE);
    }
    return key;
  }

  private get timeoutMs(): number {
    const value = Number(this.config.get('TEMPLATE_ENGINE_TIMEOUT_MS'));
    return Number.isFinite(value) && value > 0 ? value : DEFAULT_TIMEOUT_MS;
  }

  private async send(path: string, init: RequestInit = {}): Promise<Response> {
    const headers = new Headers(init.headers);
    headers.set('x-api-key', this.apiKey);
    try {
      return await fetch(`${this.baseUrl}${path}`, {
        ...init,
        headers,
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch {
      throw new TemplateEngineUnavailableError(UNAVAILABLE_MESSAGE);
    }
  }

  private async readEnvelope<T>(response: Response): Promise<Envelope<T>> {
    try {
      return (await response.json()) as Envelope<T>;
    } catch {
      throw new TemplateEngineUnavailableError(UNAVAILABLE_MESSAGE);
    }
  }

  private async unwrap<T>(response: Response): Promise<T> {
    const envelope = await this.readEnvelope<T>(response);
    if (!response.ok || envelope.success === false || !envelope.data) {
      throw new TemplateEngineUnavailableError(UNAVAILABLE_MESSAGE);
    }
    return envelope.data;
  }

  async resolveByCode(code: string): Promise<TemplateEngineTemplate> {
    const response = await this.send(
      `/external/plantillas/por-codigo/${encodeURIComponent(code)}`,
    );
    const data = await this.unwrap<{ id?: string; versionNumero?: number }>(
      response,
    );
    if (!data.id) {
      throw new TemplateEngineUnavailableError(UNAVAILABLE_MESSAGE);
    }
    return { id: data.id, versionNumber: data.versionNumero ?? null };
  }

  async requestDocument(
    templateId: string,
    serieCode: string,
    payload: Record<string, unknown>,
  ): Promise<TemplateEngineRequestedDocument> {
    const response = await this.send(
      `/external/plantillas/${encodeURIComponent(templateId)}/documentos`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ serieCodigo: serieCode, payload }),
      },
    );
    if (response.status === 422) {
      const envelope = await this.readEnvelope<{ errores?: RawFieldError[] }>(
        response,
      );
      const errors = envelope.data?.errores;
      if (Array.isArray(errors) && errors.length > 0) {
        const fields: TemplateEnginePayloadField[] = errors.map((entry) => ({
          field: entry.campo ?? '',
          message: entry.mensaje ?? '',
        }));
        throw new TemplateEnginePayloadError(
          envelope.message ?? 'El payload no cumple la plantilla.',
          fields,
        );
      }
      throw new TemplateEngineUnavailableError(UNAVAILABLE_MESSAGE);
    }
    return this.toRequestedDocument(
      await this.unwrap<RawRequestedDocument>(response),
    );
  }

  async getDocumentStatus(
    documentId: string,
  ): Promise<TemplateEngineDocumentStatus> {
    const response = await this.send(
      `/external/documentos/${encodeURIComponent(documentId)}`,
    );
    const data = await this.unwrap<RawRequestedDocument>(response);
    return {
      ...this.toRequestedDocument({ ...data, documentoId: documentId }),
      error: data.error ?? null,
    };
  }

  async downloadPdf(documentId: string): Promise<Buffer> {
    const response = await this.send(
      `/external/documentos/${encodeURIComponent(documentId)}/archivo`,
    );
    if (!response.ok) {
      throw new TemplateEngineUnavailableError(UNAVAILABLE_MESSAGE);
    }
    try {
      return Buffer.from(await response.arrayBuffer());
    } catch {
      throw new TemplateEngineUnavailableError(UNAVAILABLE_MESSAGE);
    }
  }

  private toRequestedDocument(
    data: RawRequestedDocument,
  ): TemplateEngineRequestedDocument {
    if (!data.documentoId || !data.estado) {
      throw new TemplateEngineUnavailableError(UNAVAILABLE_MESSAGE);
    }
    return {
      documentId: data.documentoId,
      printedNumber: data.consecutivoImpreso ?? null,
      state: data.estado,
    };
  }
}
