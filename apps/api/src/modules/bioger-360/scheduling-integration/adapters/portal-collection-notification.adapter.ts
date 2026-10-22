import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MAIL_PORT, type MailPort } from '../../../mail/domain/ports/mail.port';
import { PrismaService } from '../../../prisma/prisma.service';
import type {
  CollectionNotificationPort,
  CollectionRecordedNotification,
} from '../../../route-scheduling/domain/ports/collection-notification.port';

const COLLECTION_RECORDED_TYPE = 'COLLECTION_RECORDED';

const notificationDateTime = new Intl.DateTimeFormat('es-CO', {
  timeZone: 'America/Bogota',
  dateStyle: 'medium',
  timeStyle: 'short',
});

@Injectable()
export class PortalCollectionNotificationAdapter implements CollectionNotificationPort {
  private readonly logger = new Logger(
    PortalCollectionNotificationAdapter.name,
  );

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    @Inject(MAIL_PORT) private readonly mailer: MailPort,
  ) {}

  async notifyCollectionRecorded(
    notification: CollectionRecordedNotification,
  ): Promise<void> {
    const { organizationId, clientId, scheduledServiceId } = notification;
    const accounts = await this.prisma.clientPortalAccount.findMany({
      where: { organizationId, clientId },
      select: { userId: true, user: { select: { email: true } } },
    });
    if (accounts.length === 0) return;

    const [client, wasteRequest] = await Promise.all([
      this.prisma.client.findFirst({
        where: { id: clientId, organizationId },
        select: { name: true },
      }),
      this.prisma.wasteRequest.findFirst({
        where: { organizationId, clientId, scheduledServiceId },
        orderBy: { createdAt: 'asc' },
        select: { id: true, folio: true },
      }),
    ]);

    const reference =
      notification.serviceNumber ?? wasteRequest?.folio ?? 'programado';
    await this.prisma.clientPortalNotification.createMany({
      data: accounts.map((account) => ({
        organizationId,
        clientId,
        userId: account.userId,
        type: COLLECTION_RECORDED_TYPE,
        title: 'Recolección realizada',
        body: `Servicio ${reference} · ${notificationDateTime.format(notification.recordedAt)}`,
        scheduledServiceId,
        wasteRequestId: wasteRequest?.id ?? null,
      })),
    });

    if (!wasteRequest) return;

    const baseUrl = (
      this.config.get<string>('WEB_URL') ?? 'http://localhost:5173'
    ).replace(/\/+$/, '');
    const recipients = [
      ...new Set(accounts.map((account) => account.user.email)),
    ];
    const results = await Promise.allSettled(
      recipients.map((email) =>
        this.mailer.sendCollectionRecordedEmail(
          email,
          {
            clientName: client?.name ?? null,
            serviceNumber: notification.serviceNumber,
            folio: wasteRequest.folio,
            recordedAt: notification.recordedAt.toISOString(),
            manifestNumber: notification.manifestNumber,
            discharges: notification.discharges.map((discharge) => ({
              wasteTypeName: discharge.wasteTypeName ?? 'Residuo',
              disposalCellName: discharge.disposalCellName,
              quantity: discharge.quantity,
              unitName: discharge.unitName,
            })),
            portalUrl: `${baseUrl}/portal/${wasteRequest.id}`,
          },
          { organizationId, clientId },
        ),
      ),
    );
    for (const result of results) {
      if (result.status === 'rejected') {
        this.logger.error(
          `No se pudo encolar el aviso de recolección del servicio ${scheduledServiceId}`,
          result.reason,
        );
      }
    }
  }
}
