import { Injectable, NotFoundException } from '@nestjs/common';
import {
  parseWeighingSettings,
  serializeWeighingSettings,
  type OrganizationWeighingSettings,
  type UpdateOrganizationWeighing,
} from '@repo/shared';
import { PrismaService } from '../../../platform/prisma/prisma.service';
import { AuditLogService } from '../../../core/audit/application/audit-log.service';

const SECRET_MASK = '••••••';

function normalizeText(value: string | null | undefined): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function maskSecret(value: string | null): string | null {
  return value ? SECRET_MASK : null;
}

function withMaskedSecrets(
  settings: OrganizationWeighingSettings,
): OrganizationWeighingSettings {
  return {
    ...settings,
    scaleAgent: {
      ...settings.scaleAgent,
      aesKey: maskSecret(settings.scaleAgent.aesKey),
      aesIv: maskSecret(settings.scaleAgent.aesIv),
    },
  };
}

@Injectable()
export class WeighingSettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogService: AuditLogService,
  ) {}

  async find(organizationId: string): Promise<OrganizationWeighingSettings> {
    const organization = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      select: { metadata: true },
    });
    if (!organization) {
      throw new NotFoundException('Organización no encontrada.');
    }
    return parseWeighingSettings(organization.metadata);
  }

  async isEnabled(organizationId: string): Promise<boolean> {
    const organization = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      select: { metadata: true },
    });
    return parseWeighingSettings(organization?.metadata).enabled;
  }

  async update(
    organizationId: string,
    input: UpdateOrganizationWeighing,
    actorUserId: string,
  ): Promise<OrganizationWeighingSettings> {
    const { before, after } = await this.prisma.$transaction(async (tx) => {
      const organization = await tx.organization.findUnique({
        where: { id: organizationId },
        select: { metadata: true },
      });
      if (!organization) {
        throw new NotFoundException('Organización no encontrada.');
      }
      const current = parseWeighingSettings(organization.metadata);
      const next: OrganizationWeighingSettings = {
        enabled: input.enabled ?? current.enabled,
        scaleReader: input.scaleReader ?? current.scaleReader,
        scaleSerial: input.scaleSerial
          ? {
              ...input.scaleSerial,
              command: input.scaleSerial.command?.length
                ? input.scaleSerial.command
                : null,
            }
          : current.scaleSerial,
        scaleAgent: input.scaleAgent
          ? {
              url: normalizeText(input.scaleAgent.url),
              request: normalizeText(input.scaleAgent.request),
              aesKey: normalizeText(input.scaleAgent.aesKey),
              aesIv: normalizeText(input.scaleAgent.aesIv),
            }
          : current.scaleAgent,
        ticketHeader: input.ticketHeader
          ? {
              legalName: normalizeText(input.ticketHeader.legalName),
              taxId: normalizeText(input.ticketHeader.taxId),
              facilityName: normalizeText(input.ticketHeader.facilityName),
              address: normalizeText(input.ticketHeader.address),
              phone: normalizeText(input.ticketHeader.phone),
            }
          : current.ticketHeader,
      };
      const updated = await tx.organization.update({
        where: { id: organizationId },
        data: {
          metadata: serializeWeighingSettings(organization.metadata, next),
        },
        select: { metadata: true },
      });
      return {
        before: current,
        after: parseWeighingSettings(updated.metadata),
      };
    });

    if (before.enabled !== after.enabled) {
      await this.record(organizationId, actorUserId, {
        action: after.enabled
          ? 'organization.weighingEnabled'
          : 'organization.weighingDisabled',
        changes: { enabled: { from: before.enabled, to: after.enabled } },
        before,
        after,
      });
    }

    const agentChanges: Record<
      string,
      { from: string | number | null; to: string | number | null }
    > = {};
    if (before.scaleReader !== after.scaleReader) {
      agentChanges.scaleReader = {
        from: before.scaleReader,
        to: after.scaleReader,
      };
    }
    for (const field of [
      'baudRate',
      'dataBits',
      'stopBits',
      'parity',
      'command',
      'stableReadings',
    ] as const) {
      if (before.scaleSerial[field] !== after.scaleSerial[field]) {
        agentChanges[`serial.${field}`] = {
          from: before.scaleSerial[field],
          to: after.scaleSerial[field],
        };
      }
    }
    if (before.scaleAgent.url !== after.scaleAgent.url) {
      agentChanges.url = {
        from: before.scaleAgent.url,
        to: after.scaleAgent.url,
      };
    }
    if (before.scaleAgent.request !== after.scaleAgent.request) {
      agentChanges.request = {
        from: before.scaleAgent.request,
        to: after.scaleAgent.request,
      };
    }
    for (const field of ['aesKey', 'aesIv'] as const) {
      if (before.scaleAgent[field] !== after.scaleAgent[field]) {
        agentChanges[field] = {
          from: maskSecret(before.scaleAgent[field]),
          to: maskSecret(after.scaleAgent[field]),
        };
      }
    }
    if (Object.keys(agentChanges).length > 0) {
      await this.record(organizationId, actorUserId, {
        action: 'organization.scaleAgentUpdated',
        changes: agentChanges,
        before,
        after,
      });
    }

    const headerChanges: Record<
      string,
      { from: string | null; to: string | null }
    > = {};
    for (const field of Object.keys(
      after.ticketHeader,
    ) as (keyof typeof after.ticketHeader)[]) {
      if (before.ticketHeader[field] !== after.ticketHeader[field]) {
        headerChanges[field] = {
          from: before.ticketHeader[field],
          to: after.ticketHeader[field],
        };
      }
    }
    if (Object.keys(headerChanges).length > 0) {
      await this.record(organizationId, actorUserId, {
        action: 'organization.ticketHeaderUpdated',
        changes: headerChanges,
        before,
        after,
      });
    }

    return after;
  }

  private async record(
    organizationId: string,
    actorUserId: string,
    entry: {
      action: string;
      changes: Record<string, unknown>;
      before: OrganizationWeighingSettings;
      after: OrganizationWeighingSettings;
    },
  ) {
    await this.auditLogService.record({
      action: entry.action,
      entityType: 'OrganizationWeighingSettings',
      entityId: organizationId,
      organizationId,
      actorUserId,
      requestId: null,
      ipAddress: null,
      userAgent: null,
      metadata: {
        changes: entry.changes,
        before: withMaskedSecrets(entry.before),
        after: withMaskedSecrets(entry.after),
      },
    });
  }
}
