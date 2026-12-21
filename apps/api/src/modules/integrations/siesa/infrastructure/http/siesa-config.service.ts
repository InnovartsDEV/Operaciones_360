import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Prisma } from '@prisma/client';
import {
  INTEGRATION_SECRET_MASK,
  SIESA_DEFAULT_ACCOUNT_STATEMENT_QUERY,
  SIESA_DEFAULT_CLIENTS_QUERY,
  SIESA_DEFAULT_TIMEOUT_MS,
  type SiesaSettings,
  type UpdateSiesaSettings,
} from '@repo/shared';
import { PrismaService } from '../../../../platform/prisma/prisma.service';
import {
  openSecret,
  sealSecret,
} from '../../../../../common/crypto/secret-box';
import { SiesaIntegrationException } from '../../domain/errors/siesa-integration.exception';

export type SiesaConnection = {
  organizationId: string;
  baseUrl: string;
  timeoutMs: number;
  idCompania: string;
  conniKey: string;
  conniToken: string;
  clientsQueryDescription: string;
  accountStatementQueryDescription: string;
  clientNitField: string | undefined;
};

type StoredSiesaConfig = {
  baseUrl?: string | null;
  idCompania?: string | null;
  conniKey?: string | null;
  conniToken?: string | null;
  clientsQueryDescription?: string | null;
  accountStatementQueryDescription?: string | null;
  clientNitField?: string | null;
  timeoutMs?: number | null;
};

const PROVIDER = 'SIESA' as const;

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function siesaEndpoint(value: unknown): string | null {
  const url = text(value);
  if (!url) return null;
  const base = url.replace(/\/+$/, '');
  return /\/EjecutarConsulta$/i.test(base)
    ? base
    : `${base}/EjecutarConsulta`;
}

@Injectable()
export class SiesaConfigService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  private get secretKey(): string | undefined {
    return this.config.get<string>('INTEGRATIONS_SECRET_KEY');
  }

  private async stored(
    organizationId: string,
  ): Promise<{ enabled: boolean; config: StoredSiesaConfig }> {
    const row = await this.prisma.organizationIntegration.findUnique({
      where: {
        organizationId_provider: { organizationId, provider: PROVIDER },
      },
      select: { enabled: true, config: true },
    });
    const config =
      row?.config &&
      typeof row.config === 'object' &&
      !Array.isArray(row.config)
        ? (row.config as StoredSiesaConfig)
        : {};
    return { enabled: row?.enabled ?? false, config };
  }

  async forOrganization(organizationId: string): Promise<SiesaConnection> {
    const { config } = await this.stored(organizationId);
    const missing = (
      [
        ['URL', siesaEndpoint(config.baseUrl)],
        ['compañía', text(config.idCompania)],
        ['ConniKey', text(config.conniKey)],
        ['ConniToken', text(config.conniToken)],
      ] as const
    )
      .filter(([, value]) => !value)
      .map(([label]) => label);
    if (missing.length > 0) {
      throw new SiesaIntegrationException(
        `Siesa no está configurado para esta empresa: falta ${missing.join(', ')}. Configúralo en la organización.`,
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
    return {
      organizationId,
      baseUrl: siesaEndpoint(config.baseUrl) as string,
      timeoutMs: config.timeoutMs ?? SIESA_DEFAULT_TIMEOUT_MS,
      idCompania: text(config.idCompania) as string,
      conniKey: openSecret(config.conniKey as string, this.secretKey),
      conniToken: openSecret(config.conniToken as string, this.secretKey),
      clientsQueryDescription:
        text(config.clientsQueryDescription) ?? SIESA_DEFAULT_CLIENTS_QUERY,
      accountStatementQueryDescription:
        text(config.accountStatementQueryDescription) ??
        SIESA_DEFAULT_ACCOUNT_STATEMENT_QUERY,
      clientNitField: text(config.clientNitField) ?? undefined,
    };
  }

  async settings(organizationId: string): Promise<SiesaSettings> {
    const { enabled, config } = await this.stored(organizationId);
    return {
      enabled,
      baseUrl: siesaEndpoint(config.baseUrl),
      idCompania: text(config.idCompania),
      conniKey: text(config.conniKey) ? INTEGRATION_SECRET_MASK : null,
      conniToken: text(config.conniToken) ? INTEGRATION_SECRET_MASK : null,
      clientsQueryDescription:
        text(config.clientsQueryDescription) ?? SIESA_DEFAULT_CLIENTS_QUERY,
      accountStatementQueryDescription:
        text(config.accountStatementQueryDescription) ??
        SIESA_DEFAULT_ACCOUNT_STATEMENT_QUERY,
      clientNitField: text(config.clientNitField),
      timeoutMs: config.timeoutMs ?? SIESA_DEFAULT_TIMEOUT_MS,
    };
  }

  private nextSecret(
    current: string | null | undefined,
    input: string | null | undefined,
  ): string | null {
    if (input === undefined || input === INTEGRATION_SECRET_MASK) {
      return current ?? null;
    }
    const value = text(input);
    return value ? sealSecret(value, this.secretKey) : null;
  }

  private nextText(
    current: string | null | undefined,
    input: string | null | undefined,
  ): string | null {
    return input === undefined ? (current ?? null) : text(input);
  }

  private nextBaseUrl(
    current: string | null | undefined,
    input: string | null | undefined,
  ): string | null {
    if (input === undefined) return siesaEndpoint(current);
    return siesaEndpoint(input);
  }

  async update(
    organizationId: string,
    input: UpdateSiesaSettings,
  ): Promise<SiesaSettings> {
    const { enabled, config } = await this.stored(organizationId);
    const next: StoredSiesaConfig = {
      baseUrl: this.nextBaseUrl(config.baseUrl, input.baseUrl),
      idCompania: this.nextText(config.idCompania, input.idCompania),
      conniKey: this.nextSecret(config.conniKey, input.conniKey),
      conniToken: this.nextSecret(config.conniToken, input.conniToken),
      clientsQueryDescription: this.nextText(
        config.clientsQueryDescription,
        input.clientsQueryDescription,
      ),
      accountStatementQueryDescription: this.nextText(
        config.accountStatementQueryDescription,
        input.accountStatementQueryDescription,
      ),
      clientNitField: this.nextText(
        config.clientNitField,
        input.clientNitField,
      ),
      timeoutMs: input.timeoutMs ?? config.timeoutMs ?? null,
    };
    const nextEnabled = input.enabled ?? enabled;
    await this.prisma.organizationIntegration.upsert({
      where: {
        organizationId_provider: { organizationId, provider: PROVIDER },
      },
      create: {
        organizationId,
        provider: PROVIDER,
        enabled: nextEnabled,
        config: next as Prisma.InputJsonObject,
      },
      update: { enabled: nextEnabled, config: next as Prisma.InputJsonObject },
    });
    return this.settings(organizationId);
  }
}
