import { Injectable, NotFoundException } from '@nestjs/common';
import { Observable } from 'rxjs';
import type {
  ClientPortalNotification,
  ClientPortalNotificationList,
  ClientPortalNotificationType,
} from '@repo/shared';
import { PrismaService } from '../../../platform/prisma/prisma.service';
import { RealtimeEventsService } from '../../../core/realtime/realtime-events.service';

const MAX_NOTIFICATIONS = 30;

@Injectable()
export class ClientPortalNotificationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeEventsService,
  ) {}

  async list(userId: string): Promise<ClientPortalNotificationList> {
    const [rows, unreadCount] = await Promise.all([
      this.prisma.clientPortalNotification.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: MAX_NOTIFICATIONS,
      }),
      this.prisma.clientPortalNotification.count({
        where: { userId, readAt: null },
      }),
    ]);
    return {
      items: rows.map(
        (row): ClientPortalNotification => ({
          id: row.id,
          type: row.type as ClientPortalNotificationType,
          title: row.title,
          body: row.body,
          scheduledServiceId: row.scheduledServiceId,
          wasteRequestId: row.wasteRequestId,
          readAt: row.readAt?.toISOString() ?? null,
          createdAt: row.createdAt.toISOString(),
        }),
      ),
      unreadCount,
    };
  }

  async markRead(userId: string, id: string): Promise<void> {
    const notification = await this.prisma.clientPortalNotification.findFirst({
      where: { id, userId },
      select: { id: true, readAt: true },
    });
    if (!notification) {
      throw new NotFoundException('Notificación no encontrada.');
    }
    if (notification.readAt) return;
    await this.prisma.clientPortalNotification.update({
      where: { id },
      data: { readAt: new Date() },
    });
  }

  async markAllRead(userId: string): Promise<void> {
    await this.prisma.clientPortalNotification.updateMany({
      where: { userId, readAt: null },
      data: { readAt: new Date() },
    });
  }

  stream(userId: string): Observable<MessageEvent> {
    return this.realtime.streamClientNotifications(userId);
  }
}
