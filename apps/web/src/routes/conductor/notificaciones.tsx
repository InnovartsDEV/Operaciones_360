import { createFileRoute } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { AlertCircle, AlertTriangle, BellOff, CalendarClock, Truck, type LucideIcon } from 'lucide-react';
import { driverNotificationsQueryOptions, formatDateTime } from '../../lib/driver-portal';
import { ApiError } from '../../lib/api-client';
import { DriverSubpageHeader } from '../../components/driver-portal/DriverSubpageHeader';
import { Alert, AlertDescription } from '../../components/ui/alert';
import { Skeleton } from '../../components/ui/skeleton';
import { OfflineOrSkeleton } from '../../components/pwa/OfflineOrSkeleton';

export const Route = createFileRoute('/conductor/notificaciones')({
    component: DriverNotificationsPage,
});

const TEMPLATE_ICONS: Record<string, LucideIcon> = {
    sendAssignmentNotice: Truck,
    sendUrgentServiceCrewAlert: AlertTriangle,
    sendUpcomingServiceReminder: CalendarClock,
};

function DriverNotificationsPage() {
    const { data: notifications, isPending, error } = useQuery(driverNotificationsQueryOptions());

    return (
        <>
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
                    <div className="flex flex-col gap-3">
                        <Skeleton className="h-16 w-full rounded-xl" />
                        <Skeleton className="h-16 w-full rounded-xl" />
                    </div>
                </OfflineOrSkeleton>
            )}

            {notifications && notifications.length === 0 && (
                <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border px-6 py-12 text-center">
                    <BellOff className="size-8 text-muted-foreground" aria-hidden="true" />
                    <p className="text-sm text-muted-foreground">No tienes notificaciones todavía.</p>
                </div>
            )}

            {notifications && notifications.length > 0 && (
                <ul className="overflow-hidden rounded-xl border border-border bg-card">
                    {notifications.map((notification) => {
                        const Icon = TEMPLATE_ICONS[notification.template] ?? CalendarClock;
                        const urgent = notification.template === 'sendUrgentServiceCrewAlert';
                        return (
                            <li
                                key={notification.id}
                                className="flex items-start gap-3 border-b border-border px-4 py-3 last:border-b-0"
                            >
                                <span
                                    className={
                                        urgent
                                            ? 'flex size-9 shrink-0 items-center justify-center rounded-lg bg-destructive/10 text-destructive'
                                            : 'flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground'
                                    }
                                >
                                    <Icon className="size-4.5" aria-hidden="true" />
                                </span>
                                <div className="flex min-w-0 flex-col gap-0.5">
                                    <p className="text-sm font-medium text-foreground">{notification.subject}</p>
                                    <p className="text-xs text-muted-foreground">
                                        {formatDateTime(notification.date)}
                                        {notification.status === 'FAILED' && ' · No se pudo entregar'}
                                    </p>
                                </div>
                            </li>
                        );
                    })}
                </ul>
            )}
        </>
    );
}
