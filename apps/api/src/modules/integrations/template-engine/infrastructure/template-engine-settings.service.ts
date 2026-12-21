import {
  BadRequestException,
  Inject,
  Injectable,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Prisma } from '@prisma/client';
import {
  INTEGRATION_SECRET_MASK,
  TEMPLATE_ENGINE_OPERATIONS,
  TEMPLATE_ENGINE_OPERATION_LABELS,
  templateEngineOperationsForOrganization,
  usesUnifiedContract,
  type TemplateEngineAvailableTemplate,
  type TemplateEngineOperation,
  type TemplateEngineSelectedTemplate,
  type TemplateEngineSettings,
  type TemplateEngineTestResult,
  type UpdateTemplateEngineSettings,
} from '@repo/shared';
import { PrismaService } from '../../../platform/prisma/prisma.service';
import { openSecret, sealSecret } from '../../../../common/crypto/secret-box';
import {
  TEMPLATE_ENGINE_PORT,
  TemplateEngineAccessError,
  TemplateEngineUnavailableError,
  type TemplateEnginePort,
} from '../../../pom/waste-requests/domain/ports/template-engine.port';

export const TEMPLATES_NOT_CONFIGURED_MESSAGE =
  'Configura las plantillas de cotización y contrato de esta empresa antes de cotizar: un superadministrador las elige en Configurar organización → Plantillas.';

export type TemplateEngineCredentials = {
  apiKey: string;
  templates: Record<
    TemplateEngineOperation,
    TemplateEngineSelectedTemplate | null
  >;
};

type StoredTemplateEngineConfig = {
  apiKey?: string | null;
  templates?: Partial<
    Record<TemplateEngineOperation, TemplateEngineSelectedTemplate | null>
  >;
};

const PROVIDER = 'TEMPLATE_ENGINE' as const;

const emptyTemplates = (): Record<
  TemplateEngineOperation,
  TemplateEngineSelectedTemplate | null
> => ({
  QUOTE: null,
  CONTRACT: null,
  CONTRACT_FULL_CYCLE: null,
  CONTRACT_DISPOSAL: null,
});

@Injectable()
export class TemplateEngineSettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    @Inject(TEMPLATE_ENGINE_PORT)
    private readonly templateEngine: TemplateEnginePort,
  ) {}

  private get secretKey(): string | undefined {
    return this.config.get<string>('INTEGRATIONS_SECRET_KEY');
  }

  async isUnifiedContract(organizationId: string): Promise<boolean> {
    const organization = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      select: { slug: true },
    });
    return usesUnifiedContract(organization?.slug);
  }

  private async operationsFor(
    organizationId: string,
  ): Promise<TemplateEngineOperation[]> {
    const organization = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      select: { slug: true },
    });
    return templateEngineOperationsForOrganization(organization?.slug);
  }

  private async stored(
    organizationId: string,
  ): Promise<StoredTemplateEngineConfig> {
    const row = await this.prisma.organizationIntegration.findUnique({
      where: {
        organizationId_provider: { organizationId, provider: PROVIDER },
      },
      select: { config: true, enabled: true },
    });
    if (!row || !row.enabled) return {};
    return row.config &&
      typeof row.config === 'object' &&
      !Array.isArray(row.config)
      ? (row.config as StoredTemplateEngineConfig)
      : {};
  }

  private templatesOf(
    config: StoredTemplateEngineConfig,
  ): Record<TemplateEngineOperation, TemplateEngineSelectedTemplate | null> {
    const templates = emptyTemplates();
    for (const operation of TEMPLATE_ENGINE_OPERATIONS) {
      const entry = config.templates?.[operation];
      templates[operation] = entry?.templateId
        ? {
            templateId: entry.templateId,
            code: entry.code ?? null,
            name: entry.name ?? null,
            serie: entry.serie ?? null,
          }
        : null;
    }
    return templates;
  }

  async credentials(
    organizationId: string,
    operations: TemplateEngineOperation[],
  ): Promise<TemplateEngineCredentials> {
    const config = await this.stored(organizationId);
    const templates = this.templatesOf(config);
    if (
      !config.apiKey ||
      operations.some((operation) => !templates[operation])
    ) {
      throw new UnprocessableEntityException(TEMPLATES_NOT_CONFIGURED_MESSAGE);
    }
    return { apiKey: openSecret(config.apiKey, this.secretKey), templates };
  }

  async settings(organizationId: string): Promise<TemplateEngineSettings> {
    const config = await this.stored(organizationId);
    return {
      apiKey: config.apiKey ? INTEGRATION_SECRET_MASK : null,
      templates: this.templatesOf(config),
    };
  }

  async update(
    organizationId: string,
    input: UpdateTemplateEngineSettings,
  ): Promise<TemplateEngineSettings> {
    const current = await this.stored(organizationId);
    let apiKey = current.apiKey ?? null;
    if (
      input.apiKey !== undefined &&
      input.apiKey !== INTEGRATION_SECRET_MASK
    ) {
      apiKey = input.apiKey?.trim()
        ? sealSecret(input.apiKey.trim(), this.secretKey)
        : null;
    }
    const templates = this.templatesOf(current);
    for (const operation of TEMPLATE_ENGINE_OPERATIONS) {
      const entry = input.templates?.[operation];
      if (entry === undefined) continue;
      templates[operation] = entry
        ? {
            templateId: entry.templateId,
            code: entry.code ?? null,
            name: entry.name ?? null,
            serie: entry.serie?.trim() || null,
          }
        : null;
    }
    const config = { apiKey, templates } as unknown as Prisma.InputJsonObject;
    await this.prisma.organizationIntegration.upsert({
      where: {
        organizationId_provider: { organizationId, provider: PROVIDER },
      },
      create: { organizationId, provider: PROVIDER, enabled: true, config },
      update: { enabled: true, config },
    });
    return this.settings(organizationId);
  }

  private async keyFor(
    organizationId: string,
    override?: string | null,
  ): Promise<string> {
    if (override?.trim() && override !== INTEGRATION_SECRET_MASK) {
      return override.trim();
    }
    const config = await this.stored(organizationId);
    if (!config.apiKey) {
      throw new BadRequestException(
        'Escribe la llave del motor de plantillas de esta empresa.',
      );
    }
    return openSecret(config.apiKey, this.secretKey);
  }

  private toHttp(error: unknown): never {
    if (error instanceof TemplateEngineAccessError) {
      throw new BadRequestException(error.message);
    }
    if (error instanceof TemplateEngineUnavailableError) {
      throw new ServiceUnavailableException(error.message);
    }
    throw error;
  }

  async listAvailable(
    organizationId: string,
    apiKeyOverride?: string | null,
  ): Promise<TemplateEngineAvailableTemplate[]> {
    const apiKey = await this.keyFor(organizationId, apiKeyOverride);
    try {
      return await this.templateEngine.listTemplates(apiKey);
    } catch (error) {
      return this.toHttp(error);
    }
  }

  async test(organizationId: string): Promise<TemplateEngineTestResult[]> {
    const config = await this.stored(organizationId);
    const templates = this.templatesOf(config);
    const apiKey = await this.keyFor(organizationId);
    const results: TemplateEngineTestResult[] = [];
    for (const operation of await this.operationsFor(organizationId)) {
      const selected = templates[operation];
      if (!selected) {
        results.push({
          operation,
          configured: false,
          valid: false,
          numbering: null,
          serieMissing: false,
          errors: [],
          message: `Falta elegir la plantilla de ${TEMPLATE_ENGINE_OPERATION_LABELS[operation].toLowerCase()}.`,
        });
        continue;
      }
      try {
        const contract = await this.templateEngine.getContract(
          apiKey,
          selected.templateId,
        );
        const published = contract.versionNumber !== null;
        const serieMissing =
          contract.numbering === 'AUTOMATICO' && !selected.serie;
        results.push({
          operation,
          configured: true,
          valid: published && !serieMissing,
          numbering: contract.numbering,
          serieMissing,
          errors: [],
          message: !published
            ? 'La plantilla no tiene una versión publicada o esta llave no puede usarla.'
            : serieMissing
              ? 'La plantilla numera sola: escribe la serie que configuraron en el motor.'
              : null,
        });
      } catch (error) {
        if (error instanceof TemplateEngineAccessError) {
          results.push({
            operation,
            configured: true,
            valid: false,
            numbering: null,
            serieMissing: false,
            errors: [],
            message: error.message,
          });
          continue;
        }
        return this.toHttp(error);
      }
    }
    return results;
  }
}
