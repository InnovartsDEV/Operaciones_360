import { bogotaNow, toBogotaWallClock } from '@/lib/date-time';
import { createFileRoute } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import type { DriverNotification } from '@repo/shared';
import { AlertCircle, AlertTriangle, BellOff, CalendarClock, MailX, Truck, type LucideIcon } from 'lucide-react';
import { driverNotificationsQueryOptions, formatTime } from '../../lib/driver-portal';
import { ApiError } from '../../lib/api-client';
import { cn } from '../../lib/utils';
import { DriverSubpageHeader } from '../../components/driver-portal/DriverSubpageHeader';
import { Alert, AlertDescription } from '../../components/ui/alert';
import { Skeleton } from '../../components/ui/skeleton';
import { OfflineOrSkeleton } from '../../components/pwa/OfflineOrSkeleton';

export const Route = createFileRoute('/conductor/notificaciones')({
    component: DriverNotificationsPage,
});

type TemplateStyle = { icon: LucideIcon; label: string; accent: string };

const TEMPLATE_STYLES: Record<string, TemplateStyle> = {
    sendAssignmentNotice: {
        icon: Truck,
        label: 'Asignación',
        accent: 'bg-primary/10 text-primary',
    },
    sendUrgentServiceCrewAlert: {
        icon: AlertTriangle,
        label: 'Urgente',
        accent: 'bg-destructive/10 text-destructive',
    },
    sendUpcomingServiceReminder: {
        icon: CalendarClock,
        label: 'Recordatorio',
        accent: 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300',
    },
};

const DEFAULT_STYLE: TemplateStyle = {
    icon: CalendarClock,
    label: 'Aviso',
    accent: 'bg-muted text-foreground',
};

const DAY_FORMATTER = new Intl.DateTimeFormat('es-CO', { weekday: 'long', day: 'numeric', month: 'long' });

function dayKey(date: Date) {
    return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

function dayLabel(date: Date) {
    const today = bogotaNow();
    const yesterday = new Date(today);
    yesterday.setDate(today.getDate() - 1);
    if (dayKey(date) === dayKey(today)) return 'Hoy';
    if (dayKey(date) === dayKey(yesterday)) return 'Ayer';
    return DAY_FORMATTER.format(date);
}

function groupByDay(notifications: DriverNotification[]) {
    const groups: { key: string; label: string; items: DriverNotification[] }[] = [];
    for (const notification of notifications) {
        const date = toBogotaWallClock(new Date(notification.date));
        const key = dayKey(date);
        const last = groups[groups.length - 1];
        if (last && last.key === key) last.items.push(notification);
        else groups.push({ key, label: dayLabel(date), items: [notification] });
    }
    return groups;
}

function DriverNotificationsPage() {
    const { data: notifications, isPending, error } = useQuery(driverNotificationsQueryOptions());
    const groups = notifications ? groupByDay(notifications) : [];

    return (
        <div className="flex w-full flex-col gap-5 md:gap-6">
            <DriverSubpageHeader title="Notificaciones" description="Avisos que te enviamos por correo." />

            {error && !notifications && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {(error as ApiError).message ?? 'No se pudieron cargar tus notificaciones.'}
                    </AlertDescription>
                </Alert>
            )}

            {isPending && (
                <OfflineOrSkeleton>
                    <div className="overflow-hidden rounded-xl border border-border bg-card">
                        <Skeleton className="h-11 w-full rounded-none" />
                        <div className="flex flex-col gap-3 p-4">
                            <Skeleton className="h-14 w-full rounded-lg" />
                            <Skeleton className="h-14 w-full rounded-lg" />
                            <Skeleton className="h-14 w-full rounded-lg" />
                        </div>
                    </div>
                </OfflineOrSkeleton>
            )}

            {notifications && notifications.length === 0 && (
                <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border px-6 py-16 text-center">
                    <span className="flex size-12 items-center justify-center rounded-full bg-muted">
                        <BellOff className="size-6 text-muted-foreground" aria-hidden="true" />
                    </span>
                    <div className="flex flex-col gap-1">
                        <p className="text-sm font-medium text-foreground">No tienes notificaciones</p>
                        <p className="text-sm text-muted-foreground">
                            Aquí verás las asignaciones y avisos de tus servicios.
                        </p>
                    </div>
                </div>
            )}

            {notifications && notifications.length > 0 && (
                <section
                    aria-labelledby="driver-inbox-title"
                    className="overflow-hidden rounded-xl border border-border bg-card"
                >
                    <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
                        <h2 id="driver-inbox-title" className="text-sm font-semibold text-foreground">
                            Bandeja
                        </h2>
                        <span className="text-xs text-muted-foreground tabular-nums">
                            {notifications.length === 1 ? '1 aviso' : `${notifications.length} avisos`}
                        </span>
                    </div>

                    {groups.map((group) => (
                        <div key={group.key}>
                            <h3 className="border-b border-border bg-muted/40 px-4 py-1.5 text-xs font-medium text-muted-foreground first-letter:uppercase">
                                {group.label}
                            </h3>
                            <ul>
                                {group.items.map((notification) => (
                                    <NotificationRow key={notification.id} notification={notification} />
                                ))}
                            </ul>
                        </div>
                    ))}
                </section>
            )}
        </div>
    );
}

function NotificationRow({ notification }: { notification: DriverNotification }) {
    const style = TEMPLATE_STYLES[notification.template] ?? DEFAULT_STYLE;
    const Icon = style.icon;
    const urgent = notification.template === 'sendUrgentServiceCrewAlert';
    const failed = notification.status === 'FAILED';

    return (
        <li
            className={cn(
                'flex items-start gap-3 border-b border-border px-4 py-3.5 last:border-b-0',
                urgent && 'bg-destructive/5',
            )}
        >
            <span
                className={cn('flex size-10 shrink-0 items-center justify-center rounded-full', style.accent)}
                aria-hidden="true"
            >
                <Icon className="size-5" />
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-1">
                <div className="flex items-start justify-between gap-3">
                    <p className="text-sm font-medium leading-snug text-foreground">{notification.subject}</p>
                    <time
                        dateTime={notification.date}
                        className="shrink-0 pt-0.5 text-xs text-muted-foreground tabular-nums"
                    >
                        {formatTime(notification.date)}
                    </time>
                </div>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                    <span className={cn('rounded-md px-1.5 py-0.5 font-medium', style.accent)}>{style.label}</span>
                    {failed && (
                        <span className="flex items-center gap-1 text-destructive">
                            <MailX className="size-3.5" aria-hidden="true" />
                            No se pudo entregar el correo
                        </span>
                    )}
                </div>
            </div>
        </li>
    );
}
