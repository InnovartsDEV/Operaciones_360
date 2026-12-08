import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  TemplateEngineAccessError,
  TemplateEnginePayloadError,
  TemplateEngineUnavailableError,
  type TemplateEngineContract,
  type TemplateEngineListedTemplate,
  type TemplateEngineNumbering,
  type TemplateEngineValidation,
  type TemplateEngineDocumentState,
  type TemplateEngineDocumentStatus,
  type TemplateEnginePayloadField,
  type TemplateEnginePort,
  type TemplateEngineRequestedDocument,
} from '../../../pom/waste-requests/domain/ports/template-engine.port';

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

  private get timeoutMs(): number {
    const value = Number(this.config.get('TEMPLATE_ENGINE_TIMEOUT_MS'));
    return Number.isFinite(value) && value > 0 ? value : DEFAULT_TIMEOUT_MS;
  }

  private async send(
    apiKey: string,
    path: string,
    init: RequestInit = {},
  ): Promise<Response> {
    const headers = new Headers(init.headers);
    headers.set('x-api-key', apiKey);
    let response: Response;
    try {
      response = await fetch(`${this.baseUrl}${path}`, {
        ...init,
        headers,
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch {
      throw new TemplateEngineUnavailableError(UNAVAILABLE_MESSAGE);
    }
    if (response.status === 401 || response.status === 403) {
      throw new TemplateEngineAccessError(
        'El motor de plantillas rechazó la llave de esta empresa. Revisa la llave en la configuración de la organización.',
      );
    }
    return response;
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

  async listTemplates(apiKey: string): Promise<TemplateEngineListedTemplate[]> {
    const response = await this.send(apiKey, '/external/plantillas');
    const data = await this.unwrap<
      {
        id?: string;
        nombre?: string;
        codigo?: string | null;
        versionPublicada?: { numero?: number } | null;
      }[]
    >(response);
    return (Array.isArray(data) ? data : [])
      .filter((entry) => !!entry.id)
      .map((entry) => ({
        id: entry.id as string,
        code: entry.codigo ?? null,
        name: entry.nombre ?? entry.codigo ?? (entry.id as string),
        publishedVersion: entry.versionPublicada?.numero ?? null,
      }));
  }

  async getContract(
    apiKey: string,
    templateId: string,
  ): Promise<TemplateEngineContract> {
    const response = await this.send(
      apiKey,
      `/external/plantillas/${encodeURIComponent(templateId)}/contrato`,
    );
    if (response.status === 404) {
      return { id: templateId, versionNumber: null, numbering: null };
    }
    const data = await this.unwrap<{
      plantillaId?: string;
      versionNumero?: number;
      consecutivo?: { origen?: TemplateEngineNumbering };
    }>(response);
    return {
      id: data.plantillaId ?? templateId,
      versionNumber: data.versionNumero ?? null,
      numbering: data.consecutivo?.origen ?? null,
    };
  }

  async validatePayload(
    apiKey: string,
    templateId: string,
    payload: Record<string, unknown>,
  ): Promise<TemplateEngineValidation> {
    const response = await this.send(
      apiKey,
      `/external/plantillas/${encodeURIComponent(templateId)}/validar`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ payload }),
      },
    );
    const data = await this.unwrap<{
      valido?: boolean;
      errores?: RawFieldError[];
    }>(response);
    return {
      valid: data.valido === true,
      errors: (data.errores ?? []).map((entry) => ({
        field: entry.campo ?? '',
        message: entry.mensaje ?? '',
      })),
    };
  }

  async requestDocument(
    apiKey: string,
    templateId: string,
    serieCode: string | null,
    payload: Record<string, unknown>,
  ): Promise<TemplateEngineRequestedDocument> {
    const response = await this.send(
      apiKey,
      `/external/plantillas/${encodeURIComponent(templateId)}/documentos`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          serieCode ? { serieCodigo: serieCode, payload } : { payload },
        ),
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
    apiKey: string,
    documentId: string,
  ): Promise<TemplateEngineDocumentStatus> {
    const response = await this.send(
      apiKey,
      `/external/documentos/${encodeURIComponent(documentId)}`,
    );
    const data = await this.unwrap<RawRequestedDocument>(response);
    return {
      ...this.toRequestedDocument({ ...data, documentoId: documentId }),
      error: data.error ?? null,
    };
  }

  async downloadPdf(apiKey: string, documentId: string): Promise<Buffer> {
    const response = await this.send(
      apiKey,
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
