import { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
    DELIVERY_PROPOSAL_KIND_LABELS,
    DELIVERY_PROPOSAL_KINDS,
    DELIVERY_PROPOSAL_STATUS_LABELS,
    DELIVERY_PROPOSAL_STATUSES,
    type DeliveryProposal,
    type DeliveryProposalKind,
    type DeliveryProposalPage,
    type DeliveryProposalPendingCount,
    type DeliveryProposalSort,
    type DeliveryProposalStatus,
} from '@repo/shared';
import {
    AlertCircle,
    Ban,
    Check,
    ChevronRight,
    CircleCheck,
    CircleDot,
    CircleX,
    History,
    Inbox,
    Repeat,
    Search,
    type LucideIcon,
} from 'lucide-react';
import { motion } from 'motion/react';
import { apiClient, ApiError } from '../lib/api-client';
import { requirePermission } from '../lib/route-guards';
import { useDebouncedValue } from '../hooks/use-debounced-value';
import {
    deliveryProposalsPendingCountQueryKey,
    deliveryProposalsQueryKey,
    formatProposalPeriod,
} from '../lib/delivery-proposal-review';
import { formatRelativeTime, groupByDate } from '../lib/relative-time';
import { rowFade, rowStagger } from '../lib/motion';
import { STALE } from '../lib/query-config';
import { cn } from '../lib/utils';
import { AppLayout } from '../components/AppLayout';
import { DeliveryProposalStatusBadge } from '../components/delivery-proposal-badges';
import { DeliveryProposalReviewForm } from '../components/forms/DeliveryProposalReviewForm';
import { OfflineOrSkeleton } from '../components/pwa/OfflineOrSkeleton';
import { Alert, AlertDescription } from '../components/ui/alert';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Separator } from '../components/ui/separator';
import { Skeleton } from '../components/ui/skeleton';
import { ResponsiveDialog, ResponsiveDialogContent } from '@/components/responsive-dialog';

export const Route = createFileRoute('/delivery-proposals')({
    beforeLoad: async ({ context }) => {
        await requirePermission(context.queryClient, 'deliveryProposal', 'read');
    },
    component: DeliveryProposalsPage,
});

const ALL = 'all';
const PAGE_SIZE = 20;

const SORT_OPTIONS: { value: DeliveryProposalSort; label: string }[] = [
    { value: 'newest', label: 'Más recientes primero' },
    { value: 'oldest', label: 'Más antiguas primero' },
];

const GROUP_OPTIONS: { value: 'date' | 'none'; label: string }[] = [
    { value: 'date', label: 'Fecha' },
    { value: 'none', label: 'Sin agrupar' },
];

const HISTORY_STATUSES = DELIVERY_PROPOSAL_STATUSES.filter((status) => status !== 'PENDIENTE');

const STATUS_ICON: Record<DeliveryProposalStatus, LucideIcon> = {
    PENDIENTE: CircleDot,
    APROBADA: CircleCheck,
    RECHAZADA: CircleX,
    CANCELADA: Ban,
};

const STATUS_ICON_CLASS: Record<DeliveryProposalStatus, string> = {
    PENDIENTE: 'text-amber-600 dark:text-amber-400',
    APROBADA: 'text-emerald-600 dark:text-emerald-400',
    RECHAZADA: 'text-destructive',
    CANCELADA: 'text-muted-foreground',
};

function DeliveryProposalsPage() {
    const [tab, setTab] = useState<'inbox' | 'history'>('inbox');
    const [kind, setKind] = useState<DeliveryProposalKind | typeof ALL>(ALL);
    const [status, setStatus] = useState<DeliveryProposalStatus | typeof ALL>(ALL);
    const [onlyReplacements, setOnlyReplacements] = useState(false);
    const [search, setSearch] = useState('');
    const [sort, setSort] = useState<DeliveryProposalSort>('newest');
    const [group, setGroup] = useState<'date' | 'none'>('date');
    const [page, setPage] = useState(1);
    const [reviewTarget, setReviewTarget] = useState<string | null>(null);
    const debouncedSearch = useDebouncedValue(search.trim());

    const { data: pending } = useQuery({
        queryKey: deliveryProposalsPendingCountQueryKey,
        queryFn: () => apiClient.get<DeliveryProposalPendingCount>('/api/delivery-proposals/pending-count'),
        staleTime: STALE.transactional,
    });
    const pendingCount = pending?.count ?? 0;

    const params = new URLSearchParams({
        tab: tab === 'inbox' ? 'pending' : 'history',
        sort,
        page: String(page),
        pageSize: String(PAGE_SIZE),
    });
    if (kind !== ALL) params.set('kind', kind);
    if (tab === 'history' && status !== ALL) params.set('status', status);
    if (onlyReplacements) params.set('onlyReplacements', 'true');
    if (debouncedSearch) params.set('search', debouncedSearch);

    const { data, isPending, error } = useQuery({
        queryKey: [
            ...deliveryProposalsQueryKey,
            'list',
            tab,
            kind,
            status,
            onlyReplacements,
            debouncedSearch,
            sort,
            page,
        ],
        queryFn: () => apiClient.get<DeliveryProposalPage>(`/api/delivery-proposals?${params.toString()}`),
        placeholderData: keepPreviousData,
    });

    const items = data?.items ?? [];
    const total = data?.total ?? 0;
    const from = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
    const to = Math.min(page * PAGE_SIZE, total);
    const groups = group === 'date' ? groupByDate(items, (item) => item.proposedAt) : [{ label: '', items }];
    const listKey = `${tab}-${kind}-${status}-${onlyReplacements}-${debouncedSearch}-${sort}-${group}-${page}`;

    function selectTab(next: 'inbox' | 'history') {
        setTab(next);
        setPage(1);
    }

    return (
        <AppLayout breadcrumbs={[{ label: 'Inicio', to: '/organizations' }, { label: 'Notificaciones' }]}>
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex flex-col gap-1">
                    <h1 className="text-2xl font-semibold text-foreground">Notificaciones</h1>
                    <p className="text-sm text-muted-foreground">
                        {pendingCount === 0
                            ? 'No hay programaciones sin revisar.'
                            : `${pendingCount} sin revisar · ${total} en ${tab === 'inbox' ? 'la bandeja' : 'el historial'}`}
                    </p>
                </div>
            </div>

            <div className="grid gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
                <aside className="flex flex-col gap-4">
                    <nav aria-label="Bandeja" className="flex flex-col gap-1">
                        <RailButton
                            active={tab === 'inbox'}
                            icon={Inbox}
                            label="Bandeja"
                            count={pendingCount}
                            onClick={() => selectTab('inbox')}
                        />
                        <RailButton
                            active={tab === 'history'}
                            icon={History}
                            label="Historial"
                            onClick={() => selectTab('history')}
                        />
                    </nav>

                    <Separator />

                    <div className="flex flex-col gap-3">
                        <p className="px-2 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                            Filtros
                        </p>
                        <button
                            type="button"
                            onClick={() => {
                                setOnlyReplacements((value) => !value);
                                setPage(1);
                            }}
                            aria-pressed={onlyReplacements}
                            className={cn(
                                'flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm transition-colors',
                                onlyReplacements
                                    ? 'bg-muted font-medium text-foreground'
                                    : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
                            )}
                        >
                            <span
                                className={cn(
                                    'flex size-4 items-center justify-center rounded-sm border',
                                    onlyReplacements ? 'border-primary bg-primary text-primary-foreground' : 'border-border',
                                )}
                            >
                                {onlyReplacements && <Check className="size-3" />}
                            </span>
                            Solo cambios
                            <Repeat className="ml-auto size-3.5" />
                        </button>
                        <div className="grid gap-1.5">
                            <Label htmlFor="notification-kind" className="px-2 text-xs">
                                Tipo
                            </Label>
                            <Select
                                value={kind}
                                onValueChange={(value) => {
                                    setKind(value as DeliveryProposalKind | typeof ALL);
                                    setPage(1);
                                }}
                            >
                                <SelectTrigger id="notification-kind" className="w-full">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value={ALL}>Todos</SelectItem>
                                    {DELIVERY_PROPOSAL_KINDS.map((value) => (
                                        <SelectItem key={value} value={value}>
                                            {DELIVERY_PROPOSAL_KIND_LABELS[value]}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        {tab === 'history' && (
                            <div className="grid gap-1.5">
                                <Label htmlFor="notification-status" className="px-2 text-xs">
                                    Estado
                                </Label>
                                <Select
                                    value={status}
                                    onValueChange={(value) => {
                                        setStatus(value as DeliveryProposalStatus | typeof ALL);
                                        setPage(1);
                                    }}
                                >
                                    <SelectTrigger id="notification-status" className="w-full">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value={ALL}>Todos</SelectItem>
                                        {HISTORY_STATUSES.map((value) => (
                                            <SelectItem key={value} value={value}>
                                                {DELIVERY_PROPOSAL_STATUS_LABELS[value]}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                        )}
                    </div>
                </aside>

                <section className="flex min-w-0 flex-col gap-3">
                    <div className="flex flex-wrap items-end gap-2">
                        <div className="relative min-w-48 flex-1">
                            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
                            <Input
                                value={search}
                                className="pl-8"
                                placeholder="Buscar por cliente, folio de programación o de solicitud"
                                aria-label="Buscar notificaciones"
                                onChange={(event) => {
                                    setSearch(event.target.value);
                                    setPage(1);
                                }}
                            />
                        </div>
                        <Select value={sort} onValueChange={(value) => setSort(value as DeliveryProposalSort)}>
                            <SelectTrigger className="w-full sm:w-52" aria-label="Ordenar notificaciones">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                {SORT_OPTIONS.map((option) => (
                                    <SelectItem key={option.value} value={option.value}>
                                        {option.label}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                        <Select
                            value={group}
                            onValueChange={(value) => setGroup(value as 'date' | 'none')}
                        >
                            <SelectTrigger className="w-full sm:w-40" aria-label="Agrupar notificaciones">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                {GROUP_OPTIONS.map((option) => (
                                    <SelectItem key={option.value} value={option.value}>
                                        Agrupar: {option.label}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>

                    {error && (
                        <Alert variant="destructive">
                            <AlertCircle />
                            <AlertDescription>
                                {(error as ApiError).message ?? 'No se pudieron cargar las notificaciones.'}
                            </AlertDescription>
                        </Alert>
                    )}

                    {isPending && (
                        <OfflineOrSkeleton>
                            <div className="flex flex-col gap-2">
                                <Skeleton className="h-10 w-full" />
                                <Skeleton className="h-10 w-full" />
                                <Skeleton className="h-10 w-full" />
                            </div>
                        </OfflineOrSkeleton>
                    )}

                    {!isPending && !error && items.length === 0 && (
                        <div className="rounded-xl border border-dashed border-border px-4 py-12 text-center">
                            <p className="text-sm text-muted-foreground">
                                {tab === 'inbox'
                                    ? 'No hay notificaciones sin revisar.'
                                    : 'Aún no hay notificaciones revisadas.'}
                            </p>
                        </div>
                    )}

                    {!isPending && !error && items.length > 0 && (
                        <motion.div
                            key={listKey}
                            variants={rowStagger}
                            initial="hidden"
                            animate="visible"
                            className="overflow-hidden rounded-xl border border-border bg-card"
                        >
                            {groups.map((dateGroup, index) => (
                                <div key={dateGroup.label || 'all'}>
                                    {dateGroup.label && (
                                        <p
                                            className={cn(
                                                'border-b border-border bg-muted/40 px-4 py-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground',
                                                index > 0 && 'border-t',
                                            )}
                                        >
                                            {dateGroup.label}
                                        </p>
                                    )}
                                    <ul className="divide-y divide-border">
                                        {dateGroup.items.map((proposal) => (
                                            <NotificationRow
                                                key={proposal.id}
                                                proposal={proposal}
                                                onOpen={() => setReviewTarget(proposal.id)}
                                            />
                                        ))}
                                    </ul>
                                </div>
                            ))}
                        </motion.div>
                    )}

                    {items.length > 0 && (
                        <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
                            <span>
                                {from}–{to} de {total}
                            </span>
                            <div className="flex gap-2">
                                <Button
                                    variant="outline"
                                    size="sm"
                                    disabled={page === 1}
                                    onClick={() => setPage((current) => Math.max(1, current - 1))}
                                >
                                    Anterior
                                </Button>
                                <Button
                                    variant="outline"
                                    size="sm"
                                    disabled={page * PAGE_SIZE >= total}
                                    onClick={() => setPage((current) => current + 1)}
                                >
                                    Siguiente
                                </Button>
                            </div>
                        </div>
                    )}
                </section>
            </div>

            <ResponsiveDialog open={!!reviewTarget} onOpenChange={(open) => !open && setReviewTarget(null)}>
                <ResponsiveDialogContent size="wide">
                    {reviewTarget && (
                        <DeliveryProposalReviewForm
                            key={reviewTarget}
                            proposalId={reviewTarget}
                            onDone={() => setReviewTarget(null)}
                        />
                    )}
                </ResponsiveDialogContent>
            </ResponsiveDialog>
        </AppLayout>
    );
}

function RailButton({
    active,
    icon: Icon,
    label,
    count,
    onClick,
}: {
    active: boolean;
    icon: LucideIcon;
    label: string;
    count?: number;
    onClick: () => void;
}) {
    return (
        <button
            type="button"
            onClick={onClick}
            aria-current={active ? 'page' : undefined}
            className={cn(
                'flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm transition-colors',
                active
                    ? 'bg-muted font-medium text-foreground'
                    : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
            )}
        >
            <Icon className="size-4" />
            <span className="flex-1 text-left">{label}</span>
            {!!count && (
                <span
                    className={cn(
                        'rounded-full px-2 text-xs font-medium tabular-nums',
                        active ? 'bg-background text-foreground' : 'bg-muted text-muted-foreground',
                    )}
                >
                    {count}
                </span>
            )}
        </button>
    );
}

function NotificationRow({ proposal, onOpen }: { proposal: DeliveryProposal; onOpen: () => void }) {
    const StatusIcon = STATUS_ICON[proposal.status];
    const unread = proposal.status === 'PENDIENTE';

    return (
        <motion.li variants={rowFade}>
            <button
                type="button"
                onClick={onOpen}
                className="group flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none"
            >
                <span className="flex w-2 shrink-0 justify-center pt-2">
                    {unread ? (
                        <>
                            <span className="size-2 rounded-full bg-primary" aria-hidden />
                            <span className="sr-only">Sin revisar</span>
                        </>
                    ) : null}
                </span>
                <StatusIcon
                    className={cn('mt-0.5 size-4 shrink-0', STATUS_ICON_CLASS[proposal.status])}
                    aria-hidden
                />
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="font-medium text-foreground">{proposal.folio}</span>
                        <span className="min-w-0 truncate text-sm text-muted-foreground">{proposal.clientName}</span>
                        {proposal.isReplacement && (
                            <span className="rounded-full border border-border px-2 text-[11px] text-muted-foreground">
                                Cambio
                            </span>
                        )}
                        <span className="sm:hidden">
                            <DeliveryProposalStatusBadge proposal={proposal} />
                        </span>
                    </span>
                    <span className="block truncate text-sm text-muted-foreground">
                        Solicitud {proposal.wasteRequestFolio} · {DELIVERY_PROPOSAL_KIND_LABELS[proposal.kind]} ·{' '}
                        {formatProposalPeriod(proposal)}
                    </span>
                </span>
                <span className="hidden shrink-0 items-center gap-3 pt-0.5 sm:flex">
                    <DeliveryProposalStatusBadge proposal={proposal} />
                    <span className="w-24 text-right text-xs whitespace-nowrap text-muted-foreground">
                        {formatRelativeTime(proposal.proposedAt)}
                    </span>
                </span>
                <ChevronRight className="mt-0.5 size-4 shrink-0 text-muted-foreground/60 transition-transform group-hover:translate-x-0.5" />
            </button>
        </motion.li>
    );
}
