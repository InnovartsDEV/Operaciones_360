import { Injectable, NotFoundException } from '@nestjs/common';
import {
  parseWeighingSettings,
  serializeWeighingSettings,
  type OrganizationWeighingSettings,
} from '@repo/shared';
import { PrismaService } from '../../../prisma/prisma.service';
import { AuditLogService } from '../../../audit/application/audit-log.service';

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
    settings: OrganizationWeighingSettings,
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
      const updated = await tx.organization.update({
        where: { id: organizationId },
        data: {
          metadata: serializeWeighingSettings(organization.metadata, settings),
        },
        select: { metadata: true },
      });
      return {
        before: parseWeighingSettings(organization.metadata),
        after: parseWeighingSettings(updated.metadata),
      };
    });

    if (before.enabled !== after.enabled) {
      await this.auditLogService.record({
        action: after.enabled
          ? 'organization.weighingEnabled'
          : 'organization.weighingDisabled',
        entityType: 'OrganizationWeighingSettings',
        entityId: organizationId,
        organizationId,
        actorUserId,
        requestId: null,
        ipAddress: null,
        userAgent: null,
        metadata: {
          changes: { enabled: { from: before.enabled, to: after.enabled } },
          before,
          after,
        },
      });
    }

    return after;
  }
}
