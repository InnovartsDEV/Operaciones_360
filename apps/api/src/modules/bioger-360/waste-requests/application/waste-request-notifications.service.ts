import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { UpdateWasteRequestNotificationSettings } from '@repo/shared';
import { PrismaService } from '../../../prisma/prisma.service';
import {
  MAIL_PORT,
  type MailPort,
  type QuotationReadyDocumentLink,
} from '../../../mail/domain/ports/mail.port';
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
    const settings =
      await this.prisma.wasteRequestNotificationSettings.findUnique({
        where: { organizationId },
      });
    return {
      commercialEmails: settings?.commercialEmails ?? [],
      accountingEmails: settings?.accountingEmails ?? [],
    };
  }

  async updateSettings(
    organizationId: string,
    dto: UpdateWasteRequestNotificationSettings,
  ) {
    const settings = await this.prisma.wasteRequestNotificationSettings.upsert({
      where: { organizationId },
      update: {
        commercialEmails: dto.commercialEmails,
        accountingEmails: dto.accountingEmails,
      },
      create: {
        organizationId,
        commercialEmails: dto.commercialEmails,
        accountingEmails: dto.accountingEmails,
      },
    });
    return {
      commercialEmails: settings.commercialEmails,
      accountingEmails: settings.accountingEmails,
    };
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
    await this.mailer.sendWasteRequestClientValidationAlert(recipients, {
      folio: wasteRequest.folio,
      requesterName: wasteRequest.requesterName,
      requesterDocumentNumber: wasteRequest.requesterDocumentNumber,
      organizationName: organization,
    });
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
    await this.mailer.sendWasteRequestCarteraRetainedAlert(recipients, {
      folio: wasteRequest.folio,
      requesterName: wasteRequest.requesterName,
      requesterDocumentNumber: wasteRequest.requesterDocumentNumber,
      organizationName: organization,
    });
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
    await this.mailer.sendWasteRequestPendingSiesaValidationAlert(recipients, {
      folio: wasteRequest.folio,
      requesterName: wasteRequest.requesterName,
      requesterDocumentNumber: wasteRequest.requesterDocumentNumber,
      organizationName: organization,
    });
  }

  async notifyQuotationReady(
    organizationId: string,
    wasteRequest: WasteRequest,
    documents: QuotationReadyDocumentLink[],
  ): Promise<void> {
    const organization = await this.organizationName(organizationId);
    const webUrl =
      this.config.get<string>('WEB_URL') ?? 'http://localhost:5173';
    await this.mailer.sendQuotationReadyEmail(wasteRequest.requesterEmail, {
      folio: wasteRequest.folio,
      organizationName: organization,
      portalUrl: `${webUrl}/portal/${wasteRequest.id}`,
      documents,
    });
  }

  async notifyClientRejection(
    organizationId: string,
    wasteRequest: WasteRequest,
    reason: string,
  ): Promise<void> {
    if (!wasteRequest.assignedMemberId) return;
    const member = await this.prisma.member.findUnique({
      where: { id: wasteRequest.assignedMemberId },
      include: { user: { select: { email: true } } },
    });
    if (!member) return;
    const organization = await this.organizationName(organizationId);
    await this.mailer.sendWasteRequestClientRejectionAlert(
      [member.user.email],
      {
        folio: wasteRequest.folio,
        requesterName: wasteRequest.requesterName,
        organizationName: organization,
        reason,
      },
    );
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
