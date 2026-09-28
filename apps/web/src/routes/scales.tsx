import { useMemo, useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Scale, DisposalSite } from '@repo/shared';
import { Plus, Pencil, Trash2, AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../lib/api-client';
import { requirePermission } from '../lib/route-guards';
import { usePermissions } from '../lib/permissions';
import { AppLayout } from '../components/AppLayout';
import { ScaleForm, scalesQueryKey } from '../components/forms/ScaleForm';
import { disposalSitesQueryKey } from '../components/forms/DisposalSiteForm';
import { StatStrip } from '../components/StatStrip';
import { WeighingTab } from '../components/WeighingTab';
import { Button } from '../components/ui/button';
import { Badge } from '../components/ui/badge';
import { Skeleton } from '../components/ui/skeleton';
import { Alert, AlertDescription } from '../components/ui/alert';
import { Table, TableHeader, TableRow, TableHead, TableCell } from '../components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { MotionTableBody, MotionTableRow } from '../components/motion-table';
import { DesktopOnly, RecordCard, RecordCardList } from '../components/record-card';
import { rowFade, rowStagger } from '../lib/motion';
import { ResponsiveDialog, ResponsiveDialogContent } from '@/components/responsive-dialog';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '../components/ui/alert-dialog';
import { OfflineOrSkeleton } from '../components/pwa/OfflineOrSkeleton';
import { useOnlineStatus } from '../hooks/use-online-status';

type ScalesSearch = { tab?: 'scales' | 'weighing' };

export const Route = createFileRoute('/scales')({
    validateSearch: (search: Record<string, unknown>): ScalesSearch => ({
        tab: search.tab === 'weighing' ? 'weighing' : undefined,
    }),
    beforeLoad: async ({ context }) => {
        await requirePermission(context.queryClient, ['scale', 'weighing']);
    },
    component: ScalesPage,
});

function ScalesPage() {
    const queryClient = useQueryClient();
    const { can, canAny } = usePermissions();
    const isOnline = useOnlineStatus();
    const { tab } = Route.useSearch();
    const navigate = Route.useNavigate();

    const hasScaleAccess = canAny('scale');
    const hasWeighingAccess = canAny('weighing');

    const activeTab = tab === 'weighing' && hasWeighingAccess ? 'weighing' : 'scales';

    const {
        data: scales,
        isPending,
        error,
    } = useQuery({
        queryKey: scalesQueryKey,
        queryFn: () => apiClient.get<Scale[]>('/api/scales'),
    });

    const { data: disposalSites } = useQuery({
        queryKey: disposalSitesQueryKey,
        queryFn: () => apiClient.get<DisposalSite[]>('/api/disposal-sites'),
    });

    const siteNameById = new Map((disposalSites ?? []).map((site) => [site.id, site.name]));

    const [editingScale, setEditingScale] = useState<Scale | null>(null);
    const [showForm, setShowForm] = useState(false);
    const [deleteTarget, setDeleteTarget] = useState<Scale | null>(null);

    const stats = useMemo(() => {
        if (!scales) return null;
        return [
            { value: scales.length, label: 'Básculas totales' },
            { value: scales.filter((s) => s.active).length, label: 'Activas' },
            { value: new Set(scales.map((s) => s.disposalSiteId)).size, label: 'Sitios de disposición' },
        ];
    }, [scales]);

    const scalesBySite = useMemo(() => {
        if (!scales) return [];
        const bySite = new Map<string, Scale[]>();
        for (const scale of scales) {
            const list = bySite.get(scale.disposalSiteId) ?? [];
            list.push(scale);
            bySite.set(scale.disposalSiteId, list);
        }
        return (disposalSites ?? [])
            .filter((site) => bySite.has(site.id))
            .map((site) => ({ site, scales: bySite.get(site.id)! }));
    }, [scales, disposalSites]);

    function startCreate() {
        setEditingScale(null);
        setShowForm(true);
    }

    function startEdit(scale: Scale) {
        setEditingScale(scale);
        setShowForm(true);
    }

    const remove = useMutation({
        mutationFn: (id: string) => apiClient.delete<Scale>(`/api/scales/${id}`),
        onSuccess: async () => {
            setDeleteTarget(null);
            toast.success('Báscula eliminada.');
            await queryClient.invalidateQueries({ queryKey: scalesQueryKey });
        },
    });

    const toggleActive = useMutation({
        mutationFn: ({ id, active }: { id: string; active: boolean }) =>
            apiClient.patch<Scale>(`/api/scales/${id}/active`, { active }),
        onSuccess: async () => {
            await queryClient.invalidateQueries({ queryKey: scalesQueryKey });
        },
        onError: (error) => {
            toast.error((error as ApiError).message ?? 'No se pudo cambiar el estado.');
        },
    });

    const renderScaleStatus = (scale: Scale) =>
        can('scale', 'toggleActive') ? (
            <Badge variant={scale.active ? 'default' : 'outline'} asChild>
                <button
                    type="button"
                    disabled={toggleActive.isPending}
                    onClick={() => toggleActive.mutate({ id: scale.id, active: !scale.active })}
                >
                    {scale.active ? 'Activa' : 'Inactiva'}
                </button>
            </Badge>
        ) : (
            <Badge variant={scale.active ? 'default' : 'outline'}>{scale.active ? 'Activa' : 'Inactiva'}</Badge>
        );

    const renderScaleActions = (scale: Scale) => (
        <>
            {can('scale', 'update') && (
                <Button variant="ghost" size="icon-sm" onClick={() => startEdit(scale)}>
                    <Pencil />
                    <span className="sr-only">Editar</span>
                </Button>
            )}
            {can('scale', 'delete') && (
                <Button
                    variant="ghost"
                    size="icon-sm"
                    className="text-destructive hover:text-destructive"
                    onClick={() => setDeleteTarget(scale)}
                >
                    <Trash2 />
                    <span className="sr-only">Eliminar</span>
                </Button>
            )}
        </>
    );

    // When only one section is accessible, skip the tab chrome entirely
    const showBothTabs = hasScaleAccess && hasWeighingAccess;

    return (
        <AppLayout breadcrumbs={[{ label: 'Inicio', to: '/organizations' }, { label: 'Básculas y pesaje' }]}>
            {showBothTabs ? (
                <Tabs
                    value={activeTab}
                    onValueChange={(value) =>
                        navigate({ search: { tab: value === 'weighing' ? 'weighing' : undefined } })
                    }
                    className="contents"
                >
                    <div className="flex flex-wrap items-center justify-between gap-4">
                        <TabsList variant={'line'}>
                            <TabsTrigger value="scales">Básculas</TabsTrigger>
                            <TabsTrigger value="weighing">Pesaje</TabsTrigger>
                        </TabsList>
                        {activeTab === 'scales' && can('scale', 'create') && (
                            <Button disabled={!isOnline} onClick={startCreate}>
                                <Plus />
                                Crear báscula
                            </Button>
                        )}
                    </div>

                    <TabsContent value="scales" className="flex flex-col gap-4">
                        <ScalesContent
                            scales={scales}
                            isPending={isPending}
                            error={error}
                            stats={stats}
                            scalesBySite={scalesBySite}
                            siteNameById={siteNameById}
                            renderScaleStatus={renderScaleStatus}
                            renderScaleActions={renderScaleActions}
                        />
                    </TabsContent>

                    <TabsContent value="weighing" className="flex flex-col gap-4">
                        <WeighingTab />
                    </TabsContent>
                </Tabs>
            ) : hasWeighingAccess ? (
                <>
                    <div className="flex flex-wrap items-center justify-between gap-4">
                        <h1 className="text-2xl font-semibold text-foreground">Pesaje en báscula</h1>
                    </div>
                    <WeighingTab />
                </>
            ) : (
                <>
                    <div className="flex flex-wrap items-center justify-between gap-4">
                        <h1 className="text-2xl font-semibold text-foreground">Básculas</h1>
                        {can('scale', 'create') && (
                            <Button disabled={!isOnline} onClick={startCreate}>
                                <Plus />
                                Crear báscula
                            </Button>
                        )}
                    </div>
                    <ScalesContent
                        scales={scales}
                        isPending={isPending}
                        error={error}
                        stats={stats}
                        scalesBySite={scalesBySite}
                        siteNameById={siteNameById}
                        renderScaleStatus={renderScaleStatus}
                        renderScaleActions={renderScaleActions}
                    />
                </>
            )}

            <ResponsiveDialog open={showForm} onOpenChange={setShowForm}>
                <ResponsiveDialogContent className="sm:max-w-lg">
                    <ScaleForm
                        scale={editingScale ?? undefined}
                        disposalSites={disposalSites}
                        onDone={() => setShowForm(false)}
                    />
                </ResponsiveDialogContent>
            </ResponsiveDialog>

            <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>¿Eliminar {deleteTarget?.name}?</AlertDialogTitle>
                        <AlertDialogDescription>Esta acción no se puede deshacer.</AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancelar</AlertDialogCancel>
                        <AlertDialogAction
                            disabled={remove.isPending}
                            onClick={() => deleteTarget && remove.mutate(deleteTarget.id)}
                        >
                            {remove.isPending ? 'Eliminando…' : 'Eliminar'}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </AppLayout>
    );
}

/* ─── Scales content (extracted to avoid duplication between tabbed and non-tabbed views) ─── */

type ScalesContentProps = {
    scales: Scale[] | undefined;
    isPending: boolean;
    error: Error | null;
    stats: { value: string | number; label: string }[] | null;
    scalesBySite: { site: DisposalSite; scales: Scale[] }[];
    siteNameById: Map<string, string>;
    renderScaleStatus: (scale: Scale) => React.ReactNode;
    renderScaleActions: (scale: Scale) => React.ReactNode;
};

function ScalesContent({
    scales,
    isPending,
    error,
    stats,
    scalesBySite,
    siteNameById,
    renderScaleStatus,
    renderScaleActions,
}: ScalesContentProps) {
    const [view, setView] = useState<'table' | 'cards'>('table');

    return (
        <Tabs value={view} onValueChange={(value) => setView(value as 'table' | 'cards')} className="contents">
            {/* <div className="flex flex-wrap items-center gap-2">
                <TabsList variant="line" className="hidden md:inline-flex">
                    <TabsTrigger value="table">Tabla</TabsTrigger>
                    <TabsTrigger value="cards">Tarjetas</TabsTrigger>
                </TabsList>
            </div> */}

            {stats && <StatStrip stats={stats} />}

            {error && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {(error as ApiError).message ?? 'No se pudieron cargar las básculas.'}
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

            {!isPending && (!scales || scales.length === 0) && (
                <p className="py-8 text-center text-sm text-muted-foreground">Todavía no hay básculas.</p>
            )}

            {!!scales?.length && (
                <>
                    <TabsContent value="table">
                        <RecordCardList>
                            {scales.map((scale) => (
                                <RecordCard
                                    key={scale.id}
                                    title={scale.name}
                                    subtitle={<span className="font-mono text-xs">{scale.code}</span>}
                                    badge={renderScaleStatus(scale)}
                                    fields={[
                                        { label: 'Sitio', value: siteNameById.get(scale.disposalSiteId) ?? '—' },
                                        { label: 'Capacidad máx.', value: scale.maxCapacity ?? '—' },
                                    ]}
                                    actions={renderScaleActions(scale)}
                                />
                            ))}
                        </RecordCardList>
                        <DesktopOnly className="rounded-lg border border-border">
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Código</TableHead>
                                        <TableHead>Nombre</TableHead>
                                        <TableHead>Sitio</TableHead>
                                        <TableHead>Capacidad máx.</TableHead>
                                        <TableHead>Estado</TableHead>
                                        <TableHead className="text-right">Acciones</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <MotionTableBody variants={rowStagger} initial="hidden" animate="visible">
                                    {scales.map((scale) => (
                                        <MotionTableRow variants={rowFade} key={scale.id}>
                                            <TableCell className="font-mono text-xs">{scale.code}</TableCell>
                                            <TableCell>{scale.name}</TableCell>
                                            <TableCell className="text-muted-foreground">
                                                {siteNameById.get(scale.disposalSiteId) ?? '—'}
                                            </TableCell>
                                            <TableCell className="text-muted-foreground">
                                                {scale.maxCapacity ?? '—'}
                                            </TableCell>
                                            <TableCell>{renderScaleStatus(scale)}</TableCell>
                                            <TableCell className="text-right">{renderScaleActions(scale)}</TableCell>
                                        </MotionTableRow>
                                    ))}
                                </MotionTableBody>
                            </Table>
                        </DesktopOnly>
                    </TabsContent>

                    <TabsContent value="cards" className="flex flex-col gap-3">
                        {scalesBySite.map(({ site, scales: siteScales }) => (
                            <Card key={site.id} size="sm">
                                <CardHeader className="flex-row items-center justify-between gap-3 space-y-0">
                                    <div className="min-w-0">
                                        <CardTitle className="truncate">{site.name}</CardTitle>
                                        {site.address && (
                                            <CardDescription className="truncate">{site.address}</CardDescription>
                                        )}
                                    </div>
                                    <Badge variant="outline" className="shrink-0">
                                        {siteScales.length} {siteScales.length === 1 ? 'báscula' : 'básculas'}
                                    </Badge>
                                </CardHeader>
                                <CardContent className="flex flex-wrap gap-2">
                                    {siteScales.map((scale) => (
                                        <div key={scale.id} className="w-52 rounded-lg border border-border p-3">
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="truncate text-sm font-medium text-foreground">
                                                    {scale.name}
                                                </span>
                                                <Badge variant={scale.active ? 'default' : 'outline'}>
                                                    {scale.active ? 'Activa' : 'Inactiva'}
                                                </Badge>
                                            </div>
                                            <p className="mt-1 font-mono text-xs text-muted-foreground">{scale.code}</p>
                                            <p className="mt-1 text-xs text-muted-foreground">
                                                Capacidad máx. {scale.maxCapacity ?? '—'}
                                            </p>
                                        </div>
                                    ))}
                                </CardContent>
                            </Card>
                        ))}
                    </TabsContent>
                </>
            )}
        </Tabs>
    );
}
