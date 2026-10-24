import { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
    DELIVERY_PROPOSAL_KINDS,
    DELIVERY_PROPOSAL_KIND_LABELS,
    type DeliveryProposal,
    type DeliveryProposalKind,
    type DeliveryProposalListTab,
    type DeliveryProposalPage,
} from '@repo/shared';
import { AlertCircle, Search } from 'lucide-react';
import { apiClient, ApiError } from '../lib/api-client';
import { requirePermission } from '../lib/route-guards';
import { usePermissions } from '../lib/permissions';
import { useDebouncedValue } from '../hooks/use-debounced-value';
import {
    deliveryProposalsQueryKey,
    formatProposalPeriod,
    formatProposedAt,
    formatProposedDate,
} from '../lib/delivery-proposal-review';
import { rowFade, rowStagger } from '../lib/motion';
import { AppLayout } from '../components/AppLayout';
import { DeliveryProposalKindLabel, DeliveryProposalStatusBadge } from '../components/delivery-proposal-badges';
import { DeliveryProposalReviewForm } from '../components/forms/DeliveryProposalReviewForm';
import { MotionTableBody, MotionTableRow } from '../components/motion-table';
import { DesktopOnly, RecordCard, RecordCardList } from '../components/record-card';
import { OfflineOrSkeleton } from '../components/pwa/OfflineOrSkeleton';
import { Alert, AlertDescription } from '../components/ui/alert';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Skeleton } from '../components/ui/skeleton';
import { Table, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/table';
import { Tabs, TabsList, TabsTrigger } from '../components/ui/tabs';
import { ResponsiveDialog, ResponsiveDialogContent } from '@/components/responsive-dialog';

export const Route = createFileRoute('/delivery-proposals')({
    beforeLoad: async ({ context }) => {
        await requirePermission(context.queryClient, 'deliveryProposal', 'read');
    },
    component: DeliveryProposalsPage,
});

const ALL_KINDS = 'all';
const PAGE_SIZE = 20;

function DeliveryProposalsPage() {
    const { can } = usePermissions();
    const [tab, setTab] = useState<DeliveryProposalListTab>('pending');
    const [kind, setKind] = useState<DeliveryProposalKind | typeof ALL_KINDS>(ALL_KINDS);
    const [search, setSearch] = useState('');
    const [page, setPage] = useState(1);
    const [reviewTarget, setReviewTarget] = useState<string | null>(null);
    const debouncedSearch = useDebouncedValue(search.trim());

    const params = new URLSearchParams({ tab, page: String(page), pageSize: String(PAGE_SIZE) });
    if (kind !== ALL_KINDS) params.set('kind', kind);
    if (debouncedSearch) params.set('search', debouncedSearch);

    const { data, isPending, error } = useQuery({
        queryKey: [...deliveryProposalsQueryKey, 'list', tab, kind, debouncedSearch, page],
        queryFn: () => apiClient.get<DeliveryProposalPage>(`/api/delivery-proposals?${params.toString()}`),
        placeholderData: keepPreviousData,
    });

    const items = data?.items ?? [];
    const total = data?.total ?? 0;
    const from = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
    const to = Math.min(page * PAGE_SIZE, total);
    const canApprove = can('deliveryProposal', 'approve');

    function actionLabel(proposal: DeliveryProposal) {
        return proposal.status === 'PENDIENTE' && canApprove ? 'Revisar' : 'Ver';
    }

    return (
        <AppLayout
            breadcrumbs={[{ label: 'Inicio', to: '/organizations' }, { label: 'Programaciones por aprobar' }]}
        >
            <div className="flex flex-wrap items-center justify-between gap-4">
                <h1 className="text-2xl font-semibold text-foreground">Programaciones por aprobar</h1>
            </div>

            <Tabs
                value={tab}
                onValueChange={(value) => {
                    setTab(value as DeliveryProposalListTab);
                    setPage(1);
                }}
            >
                <TabsList>
                    <TabsTrigger value="pending">Pendientes</TabsTrigger>
                    <TabsTrigger value="history">Historial</TabsTrigger>
                </TabsList>
            </Tabs>

            <div className="flex flex-wrap items-end gap-4">
                <div className="grid w-full max-w-xs gap-2">
                    <Label htmlFor="proposal-filter-kind">Tipo</Label>
                    <Select
                        value={kind}
                        onValueChange={(value) => {
                            setKind(value as DeliveryProposalKind | typeof ALL_KINDS);
                            setPage(1);
                        }}
                    >
                        <SelectTrigger id="proposal-filter-kind" className="w-full">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value={ALL_KINDS}>Todos</SelectItem>
                            {DELIVERY_PROPOSAL_KINDS.map((value) => (
                                <SelectItem key={value} value={value}>
                                    {DELIVERY_PROPOSAL_KIND_LABELS[value]}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
                <div className="grid w-full max-w-sm gap-2">
                    <Label htmlFor="proposal-filter-search">Cliente o folio</Label>
                    <div className="relative">
                        <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
                        <Input
                            id="proposal-filter-search"
                            value={search}
                            className="pl-8"
                            placeholder="Nombre del cliente, folio de programación o de solicitud"
                            onChange={(event) => {
                                setSearch(event.target.value);
                                setPage(1);
                            }}
                        />
                    </div>
                </div>
            </div>

            {error && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {(error as ApiError).message ?? 'No se pudieron cargar las programaciones.'}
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
                <p className="py-8 text-center text-sm text-muted-foreground">
                    {tab === 'pending'
                        ? 'No hay programaciones pendientes de aprobación.'
                        : 'Aún no hay programaciones revisadas.'}
                </p>
            )}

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

            {items.length > 0 && (
                <>
                    <RecordCardList>
                        {items.map((proposal) => (
                            <RecordCard
                                key={proposal.id}
                                title={proposal.folio}
                                subtitle={proposal.clientName}
                                badge={<DeliveryProposalStatusBadge proposal={proposal} />}
                                fields={[
                                    { label: 'Tipo', value: <DeliveryProposalKindLabel proposal={proposal} /> },
                                    { label: 'Solicitud', value: proposal.wasteRequestFolio },
                                    { label: 'Fecha y hora', value: formatProposalPeriod(proposal) },
                                    { label: 'Vehículo', value: proposal.trips[0]?.vehiclePlate || '—' },
                                    { label: 'Conductor', value: proposal.trips[0]?.driverName ?? '—' },
                                    { label: 'Enviada el', value: formatProposedAt(proposal.proposedAt) },
                                ]}
                                actions={
                                    <Button size="sm" variant="outline" onClick={() => setReviewTarget(proposal.id)}>
                                        {actionLabel(proposal)}
                                    </Button>
                                }
                            />
                        ))}
                    </RecordCardList>
                    <DesktopOnly className="rounded-lg border border-border">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Folio</TableHead>
                                    <TableHead>Tipo</TableHead>
                                    <TableHead>Cliente</TableHead>
                                    <TableHead>Solicitud</TableHead>
                                    <TableHead>Fecha y hora</TableHead>
                                    <TableHead>Vehículo y conductor</TableHead>
                                    <TableHead>Enviada el</TableHead>
                                    <TableHead>Estado</TableHead>
                                    <TableHead className="text-right">Acciones</TableHead>
                                </TableRow>
                            </TableHeader>
                            <MotionTableBody
                                variants={rowStagger}
                                initial="hidden"
                                animate="visible"
                                key={`${tab}-${kind}-${debouncedSearch}-${page}`}
                            >
                                {items.map((proposal) => (
                                    <MotionTableRow
                                        variants={rowFade}
                                        key={proposal.id}
                                        className="cursor-pointer"
                                        onClick={() => setReviewTarget(proposal.id)}
                                    >
                                        <TableCell className="font-medium whitespace-nowrap text-foreground">
                                            {proposal.folio}
                                        </TableCell>
                                        <TableCell>
                                            <DeliveryProposalKindLabel proposal={proposal} />
                                        </TableCell>
                                        <TableCell className="max-w-44 truncate" title={proposal.clientName}>
                                            {proposal.clientName}
                                        </TableCell>
                                        <TableCell className="whitespace-nowrap">{proposal.wasteRequestFolio}</TableCell>
                                        <TableCell className="whitespace-nowrap">
                                            {formatProposalPeriod(proposal)}
                                        </TableCell>
                                        <TableCell>
                                            <div className="flex flex-col">
                                                <span className="whitespace-nowrap">
                                                    {proposal.trips[0]?.vehiclePlate || '—'}
                                                </span>
                                                <span className="max-w-40 truncate text-xs text-muted-foreground">
                                                    {proposal.trips[0]?.driverName ?? '—'}
                                                </span>
                                            </div>
                                        </TableCell>
                                        <TableCell className="whitespace-nowrap text-muted-foreground">
                                            {formatProposedDate(proposal.proposedAt)}
                                        </TableCell>
                                        <TableCell>
                                            <DeliveryProposalStatusBadge proposal={proposal} />
                                        </TableCell>
                                        <TableCell className="text-right">
                                            <Button
                                                size="sm"
                                                variant="outline"
                                                onClick={(event) => {
                                                    event.stopPropagation();
                                                    setReviewTarget(proposal.id);
                                                }}
                                            >
                                                {actionLabel(proposal)}
                                            </Button>
                                        </TableCell>
                                    </MotionTableRow>
                                ))}
                            </MotionTableBody>
                        </Table>
                    </DesktopOnly>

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
                </>
            )}
        </AppLayout>
    );
}
