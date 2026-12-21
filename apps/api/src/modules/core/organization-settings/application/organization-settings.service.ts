import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  Optional,
} from '@nestjs/common';
import type { Prisma, SequenceScope } from '@prisma/client';
import {
  ORGANIZATION_SETTING_SCHEMAS,
  SEQUENCE_KEYS,
  isOrganizationSettingSection,
  sequenceScopeKey,
  ticketSettingsSchema,
  type SequenceCounters,
  type SequenceKey,
  type OrganizationSettingSection,
  type OrganizationSettingsBySection,
  type SequenceFormat,
} from '@repo/shared';
import { PrismaService } from '../../../platform/prisma/prisma.service';
import { moduleDisabledMessage } from '../../../../common/decorators/requires-module.decorator';
import { isModuleEnabled } from '../../../../lib/organization-modules';
import {
  getOrganizationSettings,
  invalidateOrganizationSettings,
} from '../../../../lib/organization-settings';
import {
  TICKET_PREVIEW_PORT,
  type TicketPreviewPort,
} from '../domain/ports/ticket-preview.port';

const SEQUENCE_SCOPE_BY_KEY: Record<SequenceKey, SequenceScope> = {
  orderFolio: 'ORDER_FOLIO',
  serviceNumber: 'SERVICE_NUMBER',
  proposalFolio: 'PROPOSAL_FOLIO',
  weighingTicket: 'WEIGHING_TICKET',
};

@Injectable()
export class OrganizationSettingsService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional()
    @Inject(TICKET_PREVIEW_PORT)
    private readonly ticketPreview?: TicketPreviewPort,
  ) {}

  async get<K extends OrganizationSettingSection>(
    organizationId: string,
    section: K,
  ): Promise<OrganizationSettingsBySection[K]> {
    this.assertSection(section);
    await this.assertSectionAvailable(organizationId, section);
    return getOrganizationSettings(this.prisma, organizationId, section);
  }

  async sequenceCounters(organizationId: string): Promise<SequenceCounters> {
    const year = sequenceScopeKey({ resetYearly: true });
    const rows = await this.prisma.sequenceCounter.findMany({
      where: {
        organizationId,
        scope: { in: Object.values(SEQUENCE_SCOPE_BY_KEY) },
        scopeKey: { in: ['', year] },
      },
      select: { scope: true, scopeKey: true, lastValue: true },
    });
    const valueOf = (scope: SequenceScope, scopeKey: string) =>
      rows.find((row) => row.scope === scope && row.scopeKey === scopeKey)
        ?.lastValue ?? 0;
    return Object.fromEntries(
      SEQUENCE_KEYS.map((key) => {
        const scope = SEQUENCE_SCOPE_BY_KEY[key];
        return [
          key,
          { last: valueOf(scope, ''), lastThisYear: valueOf(scope, year) },
        ];
      }),
    ) as SequenceCounters;
  }

  async getTicketNumberFormat(organizationId: string): Promise<SequenceFormat> {
    const settings = await getOrganizationSettings(
      this.prisma,
      organizationId,
      'SEQUENCES',
    );
    return settings.weighingTicket;
  }

  async previewTicket(organizationId: string, input: unknown): Promise<Buffer> {
    await this.assertSectionAvailable(organizationId, 'TICKET');
    const parsed = ticketSettingsSchema.safeParse(input);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message ?? 'La configuración no es válida.',
      );
    }
    if (!this.ticketPreview) {
      throw new Error('No se pudo generar el tiquete de ejemplo.');
    }
    return this.ticketPreview.render(organizationId, parsed.data);
  }

  async update<K extends OrganizationSettingSection>(
    organizationId: string,
    section: K,
    input: unknown,
  ): Promise<OrganizationSettingsBySection[K]> {
    this.assertSection(section);
    await this.assertSectionAvailable(organizationId, section);
    const parsed = ORGANIZATION_SETTING_SCHEMAS[section].safeParse(input);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message ?? 'La configuración no es válida.',
      );
    }
    const next = parsed.data as OrganizationSettingsBySection[K];
    await this.prisma.organizationSetting.upsert({
      where: {
        organizationId_section: { organizationId, section },
      },
      create: {
        organizationId,
        section,
        config: next as Prisma.InputJsonValue,
      },
      update: {
        config: next as Prisma.InputJsonValue,
      },
    });
    invalidateOrganizationSettings(organizationId, section);
    return next;
  }

  private assertSection(section: OrganizationSettingSection): void {
    if (!isOrganizationSettingSection(section)) {
      throw new BadRequestException('La sección de ajustes no es válida.');
    }
  }

  private async assertSectionAvailable(
    organizationId: string,
    section: OrganizationSettingSection,
  ): Promise<void> {
    if (
      section === 'TICKET' &&
      !(await isModuleEnabled(this.prisma, organizationId, 'WEIGHING'))
    ) {
      throw new ForbiddenException(moduleDisabledMessage('WEIGHING'));
    }
  }
}
