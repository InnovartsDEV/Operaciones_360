import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  WASTE_REQUEST_DEFAULT_CLOSE_TOLERANCE_PERCENT,
  type UpdateWasteRequestNotificationSettings,
  type WasteRequestProgressNotice,
} from '@repo/shared';
import { PrismaService } from '../../../platform/prisma/prisma.service';
import {
  MAIL_PORT,
  type MailPort,
  type QuotationReadyBreakdown,
  type QuotationReadyCreditStudy,
  type QuotationReadyDocumentLink,
} from '../../../platform/mail/domain/ports/mail.port';
import type { WasteRequest } from '../domain/entities/waste-request.entity';

@Injectable()
export class WasteRequestNotificationsService {
  private readonly logger = new Logger('App - WasteRequestNotifications');

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    @Inject(MAIL_PORT) private readonly mailer: MailPort,
  ) {}

  async getSettings(organizationId: string) {
    const settings = await this.prisma.orderNotificationSettings.findUnique({
      where: { organizationId },
    });
    return {
      commercialEmails: settings?.commercialEmails ?? [],
      accountingEmails: settings?.accountingEmails ?? [],
      closeTolerancePercent: settings
        ? Number(settings.closeTolerancePercent)
        : WASTE_REQUEST_DEFAULT_CLOSE_TOLERANCE_PERCENT,
    };
  }

  async updateSettings(
    organizationId: string,
    dto: UpdateWasteRequestNotificationSettings,
  ) {
    const tolerance =
      dto.closeTolerancePercent !== undefined
        ? { closeTolerancePercent: dto.closeTolerancePercent }
        : {};
    const settings = await this.prisma.orderNotificationSettings.upsert({
      where: { organizationId },
      update: {
        commercialEmails: dto.commercialEmails,
        accountingEmails: dto.accountingEmails,
        ...tolerance,
      },
      create: {
        organizationId,
        commercialEmails: dto.commercialEmails,
        accountingEmails: dto.accountingEmails,
        ...tolerance,
      },
    });
    return {
      commercialEmails: settings.commercialEmails,
      accountingEmails: settings.accountingEmails,
      closeTolerancePercent: Number(settings.closeTolerancePercent),
    };
  }

  async notifyProgress(
    organizationId: string,
    input: {
      notice: WasteRequestProgressNotice;
      folio: string;
      clientName: string;
      progress: {
        requestedKg: number | null;
        deliveredKg: number;
        shortfallKg: number | null;
        overageKg: number | null;
        tolerancePercent: number;
      };
      measuredBy?: 'WEIGHING' | 'DRIVER';
    },
  ): Promise<void> {
    const { commercialEmails } = await this.getSettings(organizationId);
    if (commercialEmails.length === 0) {
      this.logger.warn(
        `Aviso ${input.notice} de la solicitud ${input.folio} sin enviar: no hay correos comerciales configurados para la organización ${organizationId}.`,
      );
      return;
    }
    const webUrl =
      this.config.get<string>('WEB_URL') ?? 'http://localhost:5173';
    await this.mailer.sendWasteRequestProgressNotice(
      commercialEmails,
      {
        notice: input.notice,
        folio: input.folio,
        clientName: input.clientName,
        organizationName: await this.organizationName(organizationId),
        requestedKg: input.progress.requestedKg,
        deliveredKg: input.progress.deliveredKg,
        shortfallKg: input.progress.shortfallKg,
        overageKg: input.progress.overageKg,
        tolerancePercent: input.progress.tolerancePercent,
        requestUrl: `${webUrl}/orders`,
        measuredBy: input.measuredBy,
      },
      { organizationId },
    );
  }

  async notifyNewClientBlocked(
    organizationId: string,
    wasteRequest: WasteRequest,
  ): Promise<void> {
    const recipients = await this.recipientsFor(organizationId);
    if (recipients.length === 0) {
      this.logger.warn(
        `Solicitud ${wasteRequest.folio} bloqueada por cliente nuevo, pero no hay correos de comercial/contabilidad configurados para la organización ${organizationId}.`,
      );
      return;
    }
    const organization = await this.organizationName(organizationId);
    await this.mailer.sendWasteRequestClientValidationAlert(
      recipients,
      {
        folio: wasteRequest.folio,
        requesterName: wasteRequest.requesterName,
        requesterDocumentNumber: wasteRequest.requesterDocumentNumber,
        organizationName: organization,
      },
      { organizationId, clientId: wasteRequest.clientId },
    );
  }

  async notifyNewClientToVerify(
    organizationId: string,
    wasteRequest: WasteRequest,
  ): Promise<void> {
    const recipients = await this.recipientsFor(organizationId);
    if (recipients.length === 0) {
      this.logger.warn(
        `Solicitud ${wasteRequest.folio} de cliente nuevo por verificar, pero no hay correos de comercial/contabilidad configurados para la organización ${organizationId}.`,
      );
      return;
    }
    const organization = await this.organizationName(organizationId);
    const webUrl =
      this.config.get<string>('WEB_URL') ?? 'http://localhost:5173';
    await this.mailer.sendWasteRequestNewClientVerificationAlert(
      recipients,
      {
        folio: wasteRequest.folio,
        requesterName: wasteRequest.requesterName,
        requesterDocumentNumber: wasteRequest.requesterDocumentNumber,
        organizationName: organization,
        requestsUrl: `${webUrl}/orders`,
      },
      { organizationId, clientId: wasteRequest.clientId },
    );
  }

  async notifyCarteraRetained(
    organizationId: string,
    wasteRequest: WasteRequest,
  ): Promise<void> {
    const recipients = await this.recipientsFor(organizationId);
    if (recipients.length === 0) {
      this.logger.warn(
        `Solicitud ${wasteRequest.folio} retenida por cartera, pero no hay correos de comercial/contabilidad configurados para la organización ${organizationId}.`,
      );
      return;
    }
    const organization = await this.organizationName(organizationId);
    await this.mailer.sendWasteRequestCarteraRetainedAlert(
      recipients,
      {
        folio: wasteRequest.folio,
        requesterName: wasteRequest.requesterName,
        requesterDocumentNumber: wasteRequest.requesterDocumentNumber,
        organizationName: organization,
      },
      { organizationId, clientId: wasteRequest.clientId },
    );
  }

  async notifyPendingSiesaValidation(
    organizationId: string,
    wasteRequest: WasteRequest,
  ): Promise<void> {
    const recipients = await this.recipientsFor(organizationId);
    if (recipients.length === 0) {
      this.logger.warn(
        `Solicitud ${wasteRequest.folio} pendiente de validación de cartera (Siesa no disponible), pero no hay correos de comercial/contabilidad configurados para la organización ${organizationId}.`,
      );
      return;
    }
    const organization = await this.organizationName(organizationId);
    await this.mailer.sendWasteRequestPendingSiesaValidationAlert(
      recipients,
      {
        folio: wasteRequest.folio,
        requesterName: wasteRequest.requesterName,
        requesterDocumentNumber: wasteRequest.requesterDocumentNumber,
        organizationName: organization,
      },
      { organizationId, clientId: wasteRequest.clientId },
    );
  }

  async notifyQuotationReady(
    organizationId: string,
    wasteRequest: WasteRequest,
    documents: QuotationReadyDocumentLink[],
    creditStudy?: QuotationReadyCreditStudy | null,
    breakdown?: QuotationReadyBreakdown | null,
  ): Promise<void> {
    const organization = await this.organizationName(organizationId);
    const webUrl =
      this.config.get<string>('WEB_URL') ?? 'http://localhost:5173';
    await this.mailer.sendQuotationReadyEmail(
      wasteRequest.requesterEmail,
      {
        folio: wasteRequest.folio,
        organizationName: organization,
        portalUrl: `${webUrl}/portal/${wasteRequest.id}`,
        documents,
        creditStudy: creditStudy ?? null,
        breakdown: breakdown ?? null,
      },
      { organizationId, clientId: wasteRequest.clientId },
    );
  }

  async notifyClientQuoteAccepted(
    organizationId: string,
    wasteRequest: WasteRequest,
  ): Promise<void> {
    const recipients = await this.quoteDecisionRecipients(
      organizationId,
      wasteRequest,
    );
    if (recipients.length === 0) return;
    const organization = await this.organizationName(organizationId);
    await this.mailer.sendWasteRequestClientAcceptanceAlert(
      recipients,
      {
        folio: wasteRequest.folio,
        requesterName: wasteRequest.requesterName,
        organizationName: organization,
      },
      { organizationId, clientId: wasteRequest.clientId },
    );
  }

  async notifyClientRejection(
    organizationId: string,
    wasteRequest: WasteRequest,
    reason: string,
  ): Promise<void> {
    const recipients = await this.quoteDecisionRecipients(
      organizationId,
      wasteRequest,
    );
    if (recipients.length === 0) return;
    const organization = await this.organizationName(organizationId);
    await this.mailer.sendWasteRequestClientRejectionAlert(
      recipients,
      {
        folio: wasteRequest.folio,
        requesterName: wasteRequest.requesterName,
        organizationName: organization,
        reason,
      },
      { organizationId, clientId: wasteRequest.clientId },
    );
  }

  private async quoteDecisionRecipients(
    organizationId: string,
    wasteRequest: WasteRequest,
  ): Promise<string[]> {
    const recipients = new Set(await this.recipientsFor(organizationId));
    if (wasteRequest.assignedMemberId) {
      const member = await this.prisma.member.findUnique({
        where: { id: wasteRequest.assignedMemberId },
        include: { user: { select: { email: true } } },
      });
      if (member) recipients.add(member.user.email);
    }
    return [...recipients];
  }

  private async recipientsFor(organizationId: string): Promise<string[]> {
    const settings = await this.getSettings(organizationId);
    return [...settings.commercialEmails, ...settings.accountingEmails];
  }

  private async organizationName(organizationId: string): Promise<string> {
    const organization = await this.prisma.organization.findUnique({
      where: { id: organizationId },
    });
    return organization?.name ?? organizationId;
  }
}
