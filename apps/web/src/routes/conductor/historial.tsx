import { bogotaNow } from '@/lib/date-time';
import { useState } from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { DriverServiceItem } from '@repo/shared';
import {
    AlertCircle,
    AlertTriangle,
    CheckCircle2,
    ChevronLeft,
    ChevronRight,
    Clock,
    History,
    Truck,
    XCircle,
    type LucideIcon,
} from 'lucide-react';
import { driverHistoryQueryOptions, formatServiceDate, formatTime } from '../../lib/driver-portal';
import { ApiError } from '../../lib/api-client';
import { cn } from '../../lib/utils';
import { DriverSubpageHeader } from '../../components/driver-portal/DriverSubpageHeader';
import { Alert, AlertDescription } from '../../components/ui/alert';
import { Button } from '../../components/ui/button';
import { Skeleton } from '../../components/ui/skeleton';
import { OfflineOrSkeleton } from '../../components/pwa/OfflineOrSkeleton';
import { PageSizeSelect } from '../../components/page-size-select';
import { DEFAULT_PAGE_SIZE } from '../../lib/page-size';

export const Route = createFileRoute('/conductor/historial')({
    component: DriverHistoryPage,
});

type Outcome = { label: string; icon: LucideIcon; tone: string; text: string };

const OUTCOMES = {
    done: {
        label: 'Completado',
        icon: CheckCircle2,
        tone: 'bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300',
        text: 'text-green-700 dark:text-green-400',
    },
    partial: {
        label: 'Parcial',
        icon: AlertTriangle,
        tone: 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300',
        text: 'text-amber-700 dark:text-amber-400',
    },
    failed: {
        label: 'No realizado',
        icon: XCircle,
        tone: 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300',
        text: 'text-red-700 dark:text-red-400',
    },
    cancelled: {
        label: 'Cancelado',
        icon: XCircle,
        tone: 'bg-muted text-muted-foreground',
        text: 'text-muted-foreground',
    },
    inProgress: {
        label: 'En curso',
        icon: Truck,
        tone: 'bg-orange-100 text-orange-700 dark:bg-orange-950 dark:text-orange-300',
        text: 'text-orange-700 dark:text-orange-400',
    },
    pending: {
        label: 'Pendiente',
        icon: Clock,
        tone: 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300',
        text: 'text-blue-700 dark:text-blue-400',
    },
} satisfies Record<string, Outcome>;

function outcomeOf(service: DriverServiceItem): Outcome {
    if (service.executionResult === 'NO_EJECUTADO') return OUTCOMES.failed;
    if (service.executionResult === 'PARCIAL') return OUTCOMES.partial;
    switch (service.status) {
        case 'EJECUTADO':
        case 'PENDIENTE_INGRESO':
            return OUTCOMES.done;
        case 'CANCELADO':
            return OUTCOMES.cancelled;
        case 'EN_RUTA':
        case 'RECOLECTANDO':
            return OUTCOMES.inProgress;
        default:
            return OUTCOMES.pending;
    }
}

function localDateKey(date: Date) {
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${date.getFullYear()}-${month}-${day}`;
}

function dayLabel(isoDate: string) {
    const today = bogotaNow();
    const yesterday = new Date(today);
    yesterday.setDate(today.getDate() - 1);
    if (isoDate === localDateKey(today)) return 'Hoy';
    if (isoDate === localDateKey(yesterday)) return 'Ayer';
    return formatServiceDate(isoDate);
}

function groupByDay(services: DriverServiceItem[]) {
    const groups: { date: string; items: DriverServiceItem[] }[] = [];
    for (const service of services) {
        const date = service.serviceDate.slice(0, 10);
        const last = groups[groups.length - 1];
        if (last && last.date === date) last.items.push(service);
        else groups.push({ date, items: [service] });
    }
    return groups;
}

function DriverHistoryPage() {
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
    const { data, isPending, isFetching, error } = useQuery({
        ...driverHistoryQueryOptions(page, pageSize),
        placeholderData: keepPreviousData,
    });

    const totalPages = data ? Math.max(Math.ceil(data.total / data.pageSize), 1) : 1;
    const groups = data ? groupByDay(data.items) : [];

    return (
        <div className="flex w-full flex-col gap-5 md:gap-6">
            <DriverSubpageHeader
                title="Historial de servicios"
                description={
                    data
                        ? data.total === 1
                            ? '1 servicio atendido'
                            : `${data.total} servicios atendidos`
                        : 'Servicios que has atendido.'
                }
            />

            {error && !data && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>{(error as ApiError).message ?? 'No se pudo cargar tu historial.'}</AlertDescription>
                </Alert>
            )}

            {isPending && (
                <OfflineOrSkeleton>
                    <div className="overflow-hidden rounded-xl border border-border bg-card">
                        <Skeleton className="h-8 w-full rounded-none" />
                        <div className="flex flex-col gap-3 p-4">
                            <Skeleton className="h-12 w-full rounded-lg" />
                            <Skeleton className="h-12 w-full rounded-lg" />
                            <Skeleton className="h-12 w-full rounded-lg" />
                            <Skeleton className="h-12 w-full rounded-lg" />
                        </div>
                    </div>
                </OfflineOrSkeleton>
            )}

            {data && data.items.length === 0 && (
                <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border px-6 py-16 text-center">
                    <span className="flex size-12 items-center justify-center rounded-full bg-muted">
                        <History className="size-6 text-muted-foreground" aria-hidden="true" />
                    </span>
                    <div className="flex flex-col gap-1">
                        <p className="text-sm font-medium text-foreground">Aún no tienes servicios</p>
                        <p className="text-sm text-muted-foreground">Aquí verás los servicios que vayas atendiendo.</p>
                    </div>
                </div>
            )}

            {data && data.items.length > 0 && (
                <section
                    aria-label="Servicios atendidos"
                    aria-busy={isFetching}
                    className={cn(
                        'overflow-hidden rounded-xl border border-border bg-card transition-opacity',
                        isFetching && 'opacity-60',
                    )}
                >
                    {groups.map((group) => (
                        <div key={group.date}>
                            <h2 className="flex items-center justify-between border-b border-border bg-muted/40 px-4 py-1.5 text-xs font-medium text-muted-foreground">
                                <span className="first-letter:uppercase">{dayLabel(group.date)}</span>
                                <span className="tabular-nums">
                                    {group.items.length === 1 ? '1 servicio' : `${group.items.length} servicios`}
                                </span>
                            </h2>
                            <ul>
                                {group.items.map((service) => (
                                    <HistoryRow key={service.id} service={service} />
                                ))}
                            </ul>
                        </div>
                    ))}
                </section>
            )}

            {data && data.items.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                        <span className="text-sm text-muted-foreground">Por página</span>
                        <PageSizeSelect
                            id="driver-history-page-size"
                            value={pageSize}
                            onChange={(value) => {
                                setPageSize(value);
                                setPage(1);
                            }}
                        />
                    </div>
                    {totalPages > 1 && (
                        <div className="flex items-center gap-2">
                            <Button
                                variant="outline"
                                size="icon"
                                className="size-10"
                                onClick={() => setPage((p) => Math.max(p - 1, 1))}
                                disabled={page <= 1 || isFetching}
                            >
                                <ChevronLeft />
                                <span className="sr-only">Página anterior</span>
                            </Button>
                            <span className="min-w-24 text-center text-sm text-muted-foreground tabular-nums">
                                {page} de {totalPages}
                            </span>
                            <Button
                                variant="outline"
                                size="icon"
                                className="size-10"
                                onClick={() => setPage((p) => Math.min(p + 1, totalPages))}
                                disabled={page >= totalPages || isFetching}
                            >
                                <ChevronRight />
                                <span className="sr-only">Página siguiente</span>
                            </Button>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}

function HistoryRow({ service }: { service: DriverServiceItem }) {
    const outcome = outcomeOf(service);
    const Icon = outcome.icon;
    const title = service.clientName ?? service.label ?? 'Servicio';
    const time = service.completedAt ? formatTime(service.completedAt) : service.pickupTime;

    return (
        <li className="border-b border-border last:border-b-0">
            <Link
                to="/conductor/servicios/$id"
                params={{ id: service.id }}
                className="flex min-h-16 items-center gap-3 px-4 py-3 transition-colors outline-none hover:bg-muted/60 focus-visible:bg-muted active:bg-muted"
            >
                <span
                    className={cn('flex size-10 shrink-0 items-center justify-center rounded-full', outcome.tone)}
                    aria-hidden="true"
                >
                    <Icon className="size-5" />
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="truncate text-sm font-medium text-foreground">{title}</span>
                    <span className="truncate text-xs text-muted-foreground">
                        {service.address ?? 'Sin dirección registrada'}
                    </span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-0.5">
                    <span className={cn('text-xs font-medium', outcome.text)}>{outcome.label}</span>
                    {time && <span className="text-xs text-muted-foreground tabular-nums">{time}</span>}
                </span>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            </Link>
        </li>
    );
}
