import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  MAIL_PORT,
  type MailPort,
} from '../../../platform/mail/domain/ports/mail.port';
import { PrismaService } from '../../../platform/prisma/prisma.service';
import { RealtimeEventsService } from '../../../core/realtime/realtime-events.service';
import type {
  CollectionNotificationPort,
  CollectionRecordedNotification,
} from '../../../tms/domain/ports/collection-notification.port';
import { requestIdsByService } from '../../waste-requests/infrastructure/persistence/request-ids-by-service';

const COLLECTION_RECORDED_TYPE = 'COLLECTION_RECORDED';

@Injectable()
export class PortalCollectionNotificationAdapter implements CollectionNotificationPort {
  private readonly logger = new Logger(
    PortalCollectionNotificationAdapter.name,
  );

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    @Inject(MAIL_PORT) private readonly mailer: MailPort,
    private readonly realtime: RealtimeEventsService,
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

    const requestId = (
      await requestIdsByService(this.prisma, [scheduledServiceId])
    ).get(scheduledServiceId);
    const [client, wasteRequest] = await Promise.all([
      this.prisma.client.findFirst({
        where: { id: clientId, organizationId },
        select: { name: true },
      }),
      requestId
        ? this.prisma.order.findFirst({
            where: { id: requestId, organizationId, clientId },
            select: { id: true, folio: true },
          })
        : Promise.resolve(null),
    ]);

    const reference =
      notification.serviceNumber ?? wasteRequest?.folio ?? 'programado';
    await this.prisma.clientPortalNotification.createMany({
      data: accounts.map((account) => ({
        organizationId,
        clientId,
        userId: account.userId,
        type: COLLECTION_RECORDED_TYPE,
        title: notification.wasteEnabled
          ? 'Recolección realizada'
          : 'Servicio realizado',
        body: wasteRequest
          ? `Servicio ${reference} · Solicitud ${wasteRequest.folio}`
          : `Servicio ${reference} · Ruta fija`,
        scheduledServiceId,
        wasteRequestId: wasteRequest?.id ?? null,
      })),
    });
    this.realtime.publishClientNotification(
      accounts.map((account) => account.userId),
    );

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
            documentLabel: notification.documentLabel,
            wasteEnabled: notification.wasteEnabled,
            discharges: notification.discharges.map((discharge) => ({
              wasteTypeName:
                discharge.wasteTypeName ??
                (notification.wasteEnabled ? 'Residuo' : 'Producto'),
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
