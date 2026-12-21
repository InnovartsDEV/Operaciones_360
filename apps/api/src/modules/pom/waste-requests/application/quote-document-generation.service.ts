import { randomUUID } from 'crypto';
import { unlink, writeFile } from 'fs/promises';
import {
  Inject,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  CONTRACT_DOCUMENT_CODE,
  QUOTE_DOCUMENT_CODE,
  SIGNED_CONTRACT_DOCUMENT_CODE,
  SYSTEM_TEMPLATES,
  SYSTEM_TEMPLATE_BY_OPERATION,
  SYSTEM_TEMPLATE_OPERATIONS,
  type QuoteBreakdown,
  type QuoteContract,
  type QuotePreviewDocument,
  type SystemTemplateCode,
} from '@repo/shared';
import { bogotaTodayDate } from '../../../../common/date/bogota-date';
import { safeFileName } from '../../../../common/http/content-disposition';
import { FileStorageService } from '../../../../common/storage/file-storage.service';
import type { Client } from '../../../tms/clients/domain/entities/client.entity';
import type { WasteRequest } from '../domain/entities/waste-request.entity';
import type { WasteRequestDocument } from '../domain/entities/waste-request-document.entity';
import {
  WASTE_REQUEST_DOCUMENT_REPOSITORY,
  type WasteRequestDocumentRepositoryPort,
} from '../domain/ports/waste-request-document.repository.port';
import {
  TEMPLATE_ENGINE_PORT,
  TemplateEngineAccessError,
  TemplateEnginePayloadError,
  TemplateEngineUnavailableError,
  type TemplateEnginePort,
} from '../domain/ports/template-engine.port';
import {
  TemplateEngineSettingsService,
  type TemplateEngineCredentials,
} from '../../../integrations/template-engine/infrastructure/template-engine-settings.service';
import {
  QUOTE_TEMPLATE_PAYLOAD_BUILDERS,
  missingClientContractFields,
  missingWasteRequestContractFields,
} from '../domain/quote-template-payloads';

export const TEMPLATE_ENGINE_POLL_INTERVAL_MS = 1000;
export const TEMPLATE_ENGINE_TIMEOUT_MS = 45000;
export const QUOTE_PREVIEW_NUMBER = 'POR ASIGNAR';

const GENERATION_FAILED_MESSAGE =
  'No se pudo generar la cotización y el contrato. La solicitud sigue pendiente de cotización; intenta de nuevo en unos minutos.';

export type QuoteDocumentGenerationInput = {
  wasteRequest: WasteRequest;
  client: Client;
  breakdown: QuoteBreakdown;
  contract: QuoteContract;
  billingUnitNames: (string | null)[];
};

type RequestedDocument = {
  code: SystemTemplateCode;
  documentId: string;
  printedNumber: string | null;
};

type GeneratedDocument = RequestedDocument & { pdf: Buffer };

const sleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

const isoDate = (date: Date) => date.toISOString().slice(0, 10);

const isQuoteTemplate = (code: SystemTemplateCode) =>
  SYSTEM_TEMPLATES[code].operation === SYSTEM_TEMPLATE_OPERATIONS.QUOTE;

@Injectable()
export class QuoteDocumentGenerationService {
  private readonly logger = new Logger(QuoteDocumentGenerationService.name);

  constructor(
    @Inject(TEMPLATE_ENGINE_PORT)
    private readonly templateEngine: TemplateEnginePort,
    @Inject(WASTE_REQUEST_DOCUMENT_REPOSITORY)
    private readonly documentRepository: WasteRequestDocumentRepositoryPort,
    private readonly fileStorage: FileStorageService,
    private readonly templateSettings: TemplateEngineSettingsService,
  ) {}

  private async credentialsFor(
    organizationId: string,
    codes: SystemTemplateCode[],
  ): Promise<TemplateEngineCredentials> {
    return this.templateSettings.credentials(
      organizationId,
      codes.map((code) => SYSTEM_TEMPLATES[code].operation),
    );
  }

  private selectedFor(
    credentials: TemplateEngineCredentials,
    code: SystemTemplateCode,
  ) {
    const selected = credentials.templates[SYSTEM_TEMPLATES[code].operation];
    if (!selected) {
      throw new UnprocessableEntityException(
        'Configura las plantillas de cotización y contrato de esta empresa antes de cotizar.',
      );
    }
    return selected;
  }

  private async assertPayloadFits(
    credentials: TemplateEngineCredentials,
    templateId: string,
    payload: Record<string, unknown>,
  ): Promise<void> {
    const validation = await this.templateEngine.validatePayload(
      credentials.apiKey,
      templateId,
      payload,
    );
    if (!validation.valid) {
      throw new TemplateEnginePayloadError(
        'El contenido no cumple la plantilla.',
        validation.errors,
      );
    }
  }

  async templateCodesFor(
    organizationId: string,
    requiresTransport: boolean,
  ): Promise<SystemTemplateCode[]> {
    const unified = await this.templateSettings.isUnifiedContract(
      organizationId,
    );
    return [
      SYSTEM_TEMPLATE_BY_OPERATION[SYSTEM_TEMPLATE_OPERATIONS.QUOTE],
      SYSTEM_TEMPLATE_BY_OPERATION[
        unified
          ? SYSTEM_TEMPLATE_OPERATIONS.CONTRACT
          : requiresTransport
            ? SYSTEM_TEMPLATE_OPERATIONS.CONTRACT_FULL_CYCLE
            : SYSTEM_TEMPLATE_OPERATIONS.CONTRACT_DISPOSAL
      ],
    ];
  }

  assertClientData(
    client: Client,
    wasteRequest: WasteRequest,
    codes: SystemTemplateCode[],
  ): void {
    const missing = [
      ...missingClientContractFields(client),
      ...codes.flatMap((code) =>
        missingWasteRequestContractFields(wasteRequest, code),
      ),
    ];
    if (missing.length > 0) {
      throw new UnprocessableEntityException({
        message: `Faltan datos para generar el contrato: ${missing.join(', ')}. Complétalos e intenta de nuevo.`,
        fields: missing,
      });
    }
  }

  async generate(
    input: QuoteDocumentGenerationInput,
  ): Promise<WasteRequestDocument[]> {
    const { wasteRequest, client } = input;
    const codes = await this.templateCodesFor(
      wasteRequest.organizationId,
      wasteRequest.requiresTransport,
    );
    this.assertClientData(client, wasteRequest, codes);
    const credentials = await this.credentialsFor(
      wasteRequest.organizationId,
      codes,
    );

    const today = isoDate(bogotaTodayDate());
    const deadline = Date.now() + TEMPLATE_ENGINE_TIMEOUT_MS;
    let generated: GeneratedDocument[];

    try {
      const requested: RequestedDocument[] = [];
      let quoteNumber: string | null = null;
      for (const code of codes) {
        const selected = this.selectedFor(credentials, code);
        const payload = QUOTE_TEMPLATE_PAYLOAD_BUILDERS[code]({
          wasteRequest,
          client,
          breakdown: input.breakdown,
          today,
          contract: input.contract,
          billingUnitNames: input.billingUnitNames,
          quoteNumber,
        });
        const document = await this.templateEngine.requestDocument(
          credentials.apiKey,
          selected.templateId,
          selected.serie,
          payload,
        );
        if (isQuoteTemplate(code)) {
          if (!document.printedNumber) {
            throw new TemplateEngineUnavailableError(
              'El motor de plantillas no devolvió el consecutivo de la cotización.',
            );
          }
          quoteNumber = document.printedNumber;
        }
        requested.push({
          code,
          documentId: document.documentId,
          printedNumber: document.printedNumber,
        });
      }
      generated = await Promise.all(
        requested.map(async (entry) => {
          await this.waitUntilGenerated(
            credentials.apiKey,
            entry.documentId,
            deadline,
          );
          return {
            ...entry,
            pdf: await this.templateEngine.downloadPdf(
              credentials.apiKey,
              entry.documentId,
            ),
          };
        }),
      );
    } catch (error) {
      throw this.toHttpError(error);
    }

    const created: WasteRequestDocument[] = [];
    try {
      for (const entry of generated) {
        created.push(await this.store(wasteRequest, entry));
      }
    } catch (error) {
      await this.discard(created);
      throw error;
    }
    return created;
  }

  async buildPreview(
    input: QuoteDocumentGenerationInput,
  ): Promise<QuotePreviewDocument[]> {
    const { wasteRequest, client } = input;
    const codes = await this.templateCodesFor(
      wasteRequest.organizationId,
      wasteRequest.requiresTransport,
    );
    this.assertClientData(client, wasteRequest, codes);
    const credentials = await this.credentialsFor(
      wasteRequest.organizationId,
      codes,
    );
    const today = isoDate(bogotaTodayDate());

    try {
      return await Promise.all(
        codes.map(async (code) => {
          const selected = this.selectedFor(credentials, code);
          const template = await this.templateEngine.getContract(
            credentials.apiKey,
            selected.templateId,
          );
          if (template.versionNumber === null) {
            throw new TemplateEngineUnavailableError(
              `La plantilla ${selected.name ?? selected.templateId} no tiene una versión publicada.`,
            );
          }
          const payload = QUOTE_TEMPLATE_PAYLOAD_BUILDERS[code]({
            wasteRequest,
            client,
            breakdown: input.breakdown,
            today,
            contract: input.contract,
            billingUnitNames: input.billingUnitNames,
            quoteNumber: QUOTE_PREVIEW_NUMBER,
          });
          await this.assertPayloadFits(credentials, template.id, payload);
          return {
            templateCode: code,
            label: isQuoteTemplate(code) ? 'Cotización' : 'Contrato',
            templateId: template.id,
            versionNumber: template.versionNumber,
            payload,
          };
        }),
      );
    } catch (error) {
      throw this.toHttpError(error);
    }
  }

  async discard(documents: WasteRequestDocument[]): Promise<void> {
    for (const document of documents) {
      await this.documentRepository.delete(document.id).catch((error) => {
        this.logger.warn(
          `No se pudo eliminar el documento ${document.id}: ${String(error)}`,
        );
      });
      await unlink(this.fileStorage.resolvePath(document.storagePath)).catch(
        () => undefined,
      );
    }
  }

  async discardSuperseded(
    wasteRequestId: string,
    keepIds: string[],
  ): Promise<void> {
    const generatedCodes = new Set<string>(Object.keys(SYSTEM_TEMPLATES));
    const existing =
      await this.documentRepository.findByWasteRequest(wasteRequestId);
    const superseded = existing.filter(
      (document) =>
        !keepIds.includes(document.id) &&
        ((document.templateCode && generatedCodes.has(document.templateCode)) ||
          document.documentKind === SIGNED_CONTRACT_DOCUMENT_CODE),
    );
    await this.discard(superseded);
  }

  private async waitUntilGenerated(
    apiKey: string,
    documentId: string,
    deadline: number,
  ): Promise<void> {
    for (;;) {
      const status = await this.templateEngine.getDocumentStatus(
        apiKey,
        documentId,
      );
      if (status.state === 'GENERADO') return;
      if (status.state === 'ERROR' || status.state === 'ANULADO') {
        throw new TemplateEngineUnavailableError(
          `El motor de plantillas no pudo generar el documento ${documentId}.`,
        );
      }
      if (Date.now() + TEMPLATE_ENGINE_POLL_INTERVAL_MS > deadline) {
        throw new TemplateEngineUnavailableError(
          `El motor de plantillas no terminó el documento ${documentId} a tiempo.`,
        );
      }
      await sleep(TEMPLATE_ENGINE_POLL_INTERVAL_MS);
    }
  }

  private async store(
    wasteRequest: WasteRequest,
    entry: GeneratedDocument,
  ): Promise<WasteRequestDocument> {
    const isQuote = isQuoteTemplate(entry.code);
    const storagePath = `${randomUUID()}.pdf`;
    await writeFile(this.fileStorage.resolvePath(storagePath), entry.pdf);
    try {
      return await this.documentRepository.create({
        wasteRequestId: wasteRequest.id,
        documentKind: isQuote ? QUOTE_DOCUMENT_CODE : CONTRACT_DOCUMENT_CODE,
        originalName: safeFileName(
          `${isQuote ? 'Cotizacion' : 'Contrato'}-${entry.printedNumber ?? wasteRequest.folio}.pdf`,
        ),
        storagePath,
        mimeType: 'application/pdf',
        sizeBytes: entry.pdf.length,
        externalDocumentId: entry.documentId,
        templateCode: entry.code,
      });
    } catch (error) {
      await unlink(this.fileStorage.resolvePath(storagePath)).catch(
        () => undefined,
      );
      throw error;
    }
  }

  private toHttpError(error: unknown): Error {
    if (error instanceof TemplateEnginePayloadError) {
      const detail = error.fields
        .map((field) =>
          field.field ? `${field.field}: ${field.message}` : field.message,
        )
        .join('; ');
      return new UnprocessableEntityException({
        message: `Los datos de la cotización o del contrato no cumplen la plantilla (${detail}). Corrígelos e intenta de nuevo.`,
        fields: error.fields,
      });
    }
    if (error instanceof TemplateEngineAccessError) {
      return new UnprocessableEntityException(error.message);
    }
    if (error instanceof TemplateEngineUnavailableError) {
      this.logger.error(`Template engine: ${error.message}`);
      return new ServiceUnavailableException(GENERATION_FAILED_MESSAGE);
    }
    return error instanceof Error ? error : new Error(String(error));
  }
}
