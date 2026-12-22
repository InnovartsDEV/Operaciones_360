import { vehicleLabel } from '@repo/shared';
import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import {
  DELIVERY_WINDOW_EXPIRED_REASON,
  deliveryWindowExpiredNotice,
} from '@repo/shared';
import { PrismaService } from '../../../platform/prisma/prisma.service';
import { RealtimeEventsService } from '../../../core/realtime/realtime-events.service';
import {
  DeliveryWindowsService,
  type DeliveryWindowRow,
} from '../../../tms/scheduled-services/application/delivery-windows.service';
import { totalRequestedKg } from '../domain/waste-request-progress';
import { WasteRequestProgressService } from './waste-request-progress.service';

const EXPIRED_NOTIFICATION_TYPE = 'DELIVERY_WINDOW_EXPIRED';
const EXPIRED_NOTIFICATION_TITLE = 'Franja de ingreso vencida';

type ExpiredGroup = { organizationId: string; windows: DeliveryWindowRow[] };

@Injectable()
export class DeliveryWindowExpiryScheduler {
  private readonly logger = new Logger('App - DeliveryWindowExpiry');

  constructor(
    private readonly prisma: PrismaService,
    private readonly deliveryWindows: DeliveryWindowsService,
    private readonly progress: WasteRequestProgressService,
    private readonly realtime: RealtimeEventsService,
  ) {}

  @Cron('5 0 * * *', { timeZone: 'America/Bogota' })
  async expireWindows(): Promise<void> {
    const expired = await this.deliveryWindows.findExpiredActive(
      this.deliveryWindows.todayIso(),
    );
    const byRequest = new Map<string, ExpiredGroup>();
    for (const window of expired) {
      try {
        const closed = await this.deliveryWindows.close(
          window.organizationId,
          window.id,
          'VENCIDA',
          DELIVERY_WINDOW_EXPIRED_REASON,
          null,
        );
        if (!closed) continue;
        const group = byRequest.get(window.externalRequestId) ?? {
          organizationId: window.organizationId,
          windows: [],
        };
        group.windows.push(window);
        byRequest.set(window.externalRequestId, group);
      } catch (error) {
        this.logger.error(
          `No se pudo vencer la franja ${window.id}`,
          error instanceof Error ? error.stack : String(error),
        );
      }
    }
    for (const [wasteRequestId, group] of byRequest) {
      try {
        await this.progress.recompute(group.organizationId, wasteRequestId);
        await this.notifyExpired(group, wasteRequestId);
      } catch (error) {
        this.logger.error(
          `No se pudo procesar el vencimiento de franjas de la solicitud ${wasteRequestId}`,
          error instanceof Error ? error.stack : String(error),
        );
      }
    }
  }

  private async notifyExpired(
    group: ExpiredGroup,
    wasteRequestId: string,
  ): Promise<void> {
    const request = await this.prisma.order.findFirst({
      where: { id: wasteRequestId, organizationId: group.organizationId },
      select: {
        folio: true,
        clientId: true,
        deliveredKg: true,
        items: { select: { requestedKg: true } },
      },
    });
    if (!request) return;
    const requestedKg = totalRequestedKg(
      request.items.map((item) => ({
        requestedKg:
          item.requestedKg === null ? null : Number(item.requestedKg),
      })),
    );
    if (requestedKg === null) return;
    const shortfallKg =
      Math.round((requestedKg - Number(request.deliveredKg)) * 100) / 100;
    if (shortfallKg <= 0) return;
    const accounts = await this.prisma.clientPortalAccount.findMany({
      where: {
        organizationId: group.organizationId,
        clientId: request.clientId,
      },
      select: { userId: true },
    });
    if (accounts.length === 0) return;
    await this.prisma.clientPortalNotification.createMany({
      data: group.windows.flatMap((window) =>
        accounts.map((account) => ({
          organizationId: group.organizationId,
          clientId: request.clientId,
          userId: account.userId,
          type: EXPIRED_NOTIFICATION_TYPE,
          title: EXPIRED_NOTIFICATION_TITLE,
          body: deliveryWindowExpiredNotice(
            vehicleLabel(window.vehicle),
            shortfallKg,
            request.folio,
          ),
          wasteRequestId,
        })),
      ),
    });
    this.realtime.publishClientNotification(
      accounts.map((account) => account.userId),
    );
  }
}
