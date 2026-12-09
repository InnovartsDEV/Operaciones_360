import { useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import type { ClientPortalNotification } from '@repo/shared';
import { Bell, CheckCheck } from 'lucide-react';
import { formatEvidenceDateTime } from '../../../../lib/collection-evidence';
import {
    useMarkAllNotificationsRead,
    useMarkNotificationRead,
    usePortalNotifications,
} from '../lib/portal-services';
import { cn } from '../../../../lib/utils';
import { Button } from '../../../../components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '../../../../components/ui/popover';

function unreadLabel(count: number): string {
    if (count === 0) return 'Notificaciones, ninguna sin leer';
    return count === 1 ? 'Notificaciones, 1 sin leer' : `Notificaciones, ${count} sin leer`;
}

export function PortalNotificationsBell() {
    const [open, setOpen] = useState(false);
    const navigate = useNavigate();
    const { data } = usePortalNotifications();
    const markRead = useMarkNotificationRead();
    const markAllRead = useMarkAllNotificationsRead();

    const items = data?.items ?? [];
    const unreadCount = data?.unreadCount ?? 0;

    const openNotification = (notification: ClientPortalNotification) => {
        if (!notification.readAt) markRead.mutate(notification.id);
        setOpen(false);
        if (notification.wasteRequestId) {
            void navigate({ to: '/portal/$id', params: { id: notification.wasteRequestId } });
        } else if (notification.scheduledServiceId) {
            void navigate({
                to: '/portal/servicios/$serviceId',
                params: { serviceId: notification.scheduledServiceId },
            });
        }
    };

    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
                <Button variant="ghost" size="icon" className="relative size-11" aria-label={unreadLabel(unreadCount)}>
                    <Bell />
                    {unreadCount > 0 && (
                        <span
                            aria-hidden="true"
                            className="absolute right-1.5 top-1.5 flex min-w-4.5 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold leading-4.5 text-primary-foreground tabular-nums"
                        >
                            {unreadCount > 99 ? '99+' : unreadCount}
                        </span>
                    )}
                </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-[min(22rem,calc(100vw-2rem))] p-0">
                <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-2">
                    <p className="text-sm font-medium">Notificaciones</p>
                    <Button
                        variant="ghost"
                        size="sm"
                        className="min-h-11"
                        disabled={unreadCount === 0 || markAllRead.isPending}
                        onClick={() => markAllRead.mutate()}
                    >
                        <CheckCheck />
                        Marcar todas como leídas
                    </Button>
                </div>
                {items.length === 0 ? (
                    <p className="px-4 py-8 text-center text-sm text-muted-foreground">No tienes notificaciones</p>
                ) : (
                    <ul className="max-h-96 overflow-y-auto py-1">
                        {items.map((notification) => (
                            <li key={notification.id}>
                                <button
                                    type="button"
                                    onClick={() => openNotification(notification)}
                                    className={cn(
                                        'flex min-h-11 w-full items-start gap-3 px-4 py-2.5 text-left transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:outline-none',
                                        !notification.readAt && 'bg-primary/5',
                                    )}
                                >
                                    <span
                                        aria-hidden="true"
                                        className={cn(
                                            'mt-1.5 size-2 shrink-0 rounded-full',
                                            notification.readAt ? 'bg-transparent' : 'bg-primary',
                                        )}
                                    />
                                    <span className="flex min-w-0 flex-col gap-0.5">
                                        <span className="text-sm font-medium">
                                            {notification.title}
                                            {!notification.readAt && <span className="sr-only"> (sin leer)</span>}
                                        </span>
                                        <span className="text-[13px] text-muted-foreground">{notification.body}</span>
                                        <span className="text-xs text-muted-foreground/80">
                                            {formatEvidenceDateTime(notification.createdAt)}
                                        </span>
                                    </span>
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
            </PopoverContent>
        </Popover>
    );
}
