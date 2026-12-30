import { statusBadgeClass } from '@/lib/tone-colors';
import { EmptyState } from '@/components/empty-state';
import { useMemo, useState } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import { useNavigate } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { DisposalSite, FixedRoute } from '@repo/shared';
import { Plus, Pencil, Trash2, AlertCircle, Clock, MapPin, CheckCircle } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../../../../lib/api-client';
import { usePermissions } from '../../../../lib/permissions';
import { useBusinessTerms } from '../../../../lib/business-terms';
import { AppLayout } from '../../../../components/AppLayout';
import {
    disposalSitesQueryKey,
    formatDays,
    parseSchedule,
} from '../components/DisposalSiteForm';
import { schedulingKeys } from '../../scheduling';
import { StatStrip } from '../../../../components/StatStrip';
import { DataTable } from '../../../../components/data-table';
import { TruncatedText } from '../../../../components/truncated-text';
import { Button } from '../../../../components/ui/button';
import { Badge } from '../../../../components/ui/badge';
import { Skeleton } from '../../../../components/ui/skeleton';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../../../../components/ui/tabs';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../../../components/ui/card';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '../../../../components/ui/alert-dialog';
import { OfflineOrSkeleton } from '../../../../components/pwa/OfflineOrSkeleton';
import { RowActions } from '../../../../components/row-actions';
import { sortRowActions, useRowActionExtensions } from '../../../../lib/extensions';
import { useOnlineStatus } from '../../../../hooks/use-online-status';

export function DisposalSitesPage() {
    const queryClient = useQueryClient();
    const navigate = useNavigate();
    const { can } = usePermissions();
    const terms = useBusinessTerms();
    const isOnline = useOnlineStatus();
    const {
        data: sites,
        isPending,
        error,
    } = useQuery({
        queryKey: disposalSitesQueryKey,
        queryFn: () => apiClient.get<DisposalSite[]>('/api/disposal-sites'),
    });

    const { data: fixedRoutes } = useQuery({
        queryKey: schedulingKeys.fixedRoutes(),
        queryFn: () => apiClient.get<FixedRoute[]>('/api/route-templates'),
    });

    const [view, setView] = useState<'table' | 'cards'>('table');
    const [deleteTarget, setDeleteTarget] = useState<DisposalSite | null>(null);
    const siteExtensions = useRowActionExtensions('disposal-sites.row-actions');

    const routesBySite = useMemo(() => {
        const map = new Map<string, FixedRoute[]>();
        for (const route of fixedRoutes ?? []) {
            if (!route.disposalSiteId) continue;
            const list = map.get(route.disposalSiteId) ?? [];
            list.push(route);
            map.set(route.disposalSiteId, list);
        }
        return map;
    }, [fixedRoutes]);

    const stats = useMemo(() => {
        if (!sites) return null;
        return [
            {
                value: sites.length,
                label: terms.wasteEnabled ? 'Sitios totales' : 'Lugares totales',
                icon: <MapPin className="size-3.5 shrink-0" />,
            },
            {
                value: sites.filter((s) => s.active).length,
                label: 'Activos',
                icon: <CheckCircle className="size-3.5 shrink-0" />,
            },
        ];
    }, [sites, terms.wasteEnabled]);

    const remove = useMutation({
        mutationFn: (id: string) => apiClient.delete<DisposalSite>(`/api/disposal-sites/${id}`),
        onSuccess: async () => {
            setDeleteTarget(null);
            toast.success(terms.wasteEnabled ? 'Sitio eliminado.' : 'Lugar eliminado.');
            await queryClient.invalidateQueries({ queryKey: disposalSitesQueryKey });
        },
        onError: (error) => {
            setDeleteTarget(null);
            toast.error((error as ApiError).message ?? `No se pudo eliminar el ${terms.wasteEnabled ? 'sitio' : terms.site}.`);
        },
    });

    const toggleActive = useMutation({
        mutationFn: ({ id, active }: { id: string; active: boolean }) =>
            apiClient.patch<DisposalSite>(`/api/disposal-sites/${id}/active`, { active }),
        onSuccess: async () => {
            await queryClient.invalidateQueries({ queryKey: disposalSitesQueryKey });
        },
        onError: (error) => {
            toast.error((error as ApiError).message ?? 'No se pudo cambiar el estado.');
        },
    });

    const unloadLabel = (site: DisposalSite) =>
        site.requiresUnloadConfirmation ? 'Exige confirmar' : 'Sin confirmación';

    const renderSiteStatus = (site: DisposalSite) =>
        can('disposalSite', 'toggleActive') ? (
            <Badge variant="outline" className={statusBadgeClass(site.active)} asChild>
                <button
                    type="button"
                    disabled={toggleActive.isPending}
                    onClick={() => toggleActive.mutate({ id: site.id, active: !site.active })}
                >
                    {site.active ? 'Activo' : 'Inactivo'}
                </button>
            </Badge>
        ) : (
            <Badge variant="outline" className={statusBadgeClass(site.active)}>{site.active ? 'Activo' : 'Inactivo'}</Badge>
        );

    const renderSchedule = (schedule: string | null) => {
        const trimmed = schedule?.trim();
        if (!trimmed) {
            return <span className="text-muted-foreground">Sin horario</span>;
        }
        const ranges = parseSchedule(trimmed);
        if (ranges.length === 0) {
            return (
                <TruncatedText value={trimmed} width="max-w-64" className="text-muted-foreground" />
            );
        }
        return (
            <div className="flex max-w-80 flex-wrap gap-1.5">
                {ranges.map((range) => (
                    <span
                        key={range.id}
                        className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-border bg-muted px-2.5 py-1 text-xs text-foreground"
                    >
                        <Clock className="size-3 shrink-0 text-primary" aria-hidden="true" />
                        <span className="font-medium">{formatDays(range.days)}</span>
                        <span className="tabular-nums text-muted-foreground">
                            {range.from}–{range.to}
                        </span>
                    </span>
                ))}
            </div>
        );
    };

    const renderSiteActions = (site: DisposalSite) => (
        <RowActions
            label={terms.siteActions}
            items={sortRowActions([
                ...siteExtensions.actionsFor(site),
                ...(can('disposalSite', 'update')
                    ? [
                          {
                              order: 20,
                              label: 'Editar',
                              icon: Pencil,
                              onSelect: () =>
                                  navigate({
                                      to: '/disposal-sites/$disposalSiteId/edit',
                                      params: { disposalSiteId: site.id },
                                  }),
                          },
                      ]
                    : []),
                ...(can('disposalSite', 'delete')
                    ? [
                          {
                              order: 30,
                              label: 'Eliminar',
                              icon: Trash2,
                              destructive: true,
                              onSelect: () => setDeleteTarget(site),
                          },
                      ]
                    : []),
            ])}
        />
    );

    const columns = useMemo<ColumnDef<DisposalSite>[]>(
        () => [
            {
                id: 'actions',
                header: 'Acciones',
                enableSorting: false,
                cell: ({ row }) => renderSiteActions(row.original),
            },
            {
                accessorKey: 'code',
                header: 'Código',
                cell: ({ row }) => (
                    <span className="font-mono text-xs text-muted-foreground">{row.original.code}</span>
                ),
            },
            {
                accessorKey: 'name',
                header: 'Nombre',
                meta: { mobile: 'title' },
                cell: ({ row }) => (
                    <TruncatedText
                        value={row.original.name}
                        width="max-w-64"
                        className="font-medium"
                    />
                ),
            },
            {
                id: 'address',
                accessorFn: (row) => row.address ?? '',
                header: 'Dirección',
                cell: ({ row }) => (
                    <TruncatedText
                        value={row.original.address || '—'}
                        width="max-w-64"
                        className="text-muted-foreground"
                    />
                ),
            },
            {
                id: 'schedule',
                accessorFn: (row) => row.schedule ?? '',
                header: 'Horario',
                cell: ({ row }) => renderSchedule(row.original.schedule),
            },
            {
                accessorKey: 'capacity',
                header: 'Capacidad',
                cell: ({ row }) =>
                    row.original.capacity == null ? (
                        <span className="text-muted-foreground">Sin límite</span>
                    ) : (
                        <span className="tabular-nums text-foreground">{row.original.capacity}</span>
                    ),
            },
            {
                id: 'unload',
                accessorFn: (row) => (row.requiresUnloadConfirmation ? 'Exige confirmar' : 'Sin confirmación'),
                header: 'Descarga',
                cell: ({ row }) => (
                    <span className="whitespace-nowrap text-muted-foreground">
                        {row.original.requiresUnloadConfirmation ? 'Exige confirmar' : 'Sin confirmación'}
                    </span>
                ),
            },
            {
                id: 'active',
                accessorFn: (row) => (row.active ? 'Activo' : 'Inactivo'),
                header: 'Estado',
                cell: ({ row }) => renderSiteStatus(row.original),
            },
        ],
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [can, siteExtensions, navigate, toggleActive.isPending, terms.siteActions],
    );

    return (
        <AppLayout breadcrumbs={[{ label: 'Inicio', to: '/organizations' }, { label: terms.sitesTitle }]}>
            <Tabs value={view} onValueChange={(value) => setView(value as 'table' | 'cards')} className="contents">
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <h1 className="text-2xl font-semibold text-foreground">{terms.sitesHeading}</h1>
                    <div className="flex flex-wrap items-center gap-2">
                        <TabsList variant="line" className="hidden md:inline-flex">
                            <TabsTrigger value="table">Tabla</TabsTrigger>
                            <TabsTrigger value="cards">Tarjetas</TabsTrigger>
                        </TabsList>
                        {can('disposalSite', 'create') && (
                            <Button disabled={!isOnline} onClick={() => navigate({ to: '/disposal-sites/new' })}>
                                <Plus />
                                Crear {terms.wasteEnabled ? 'sitio' : terms.site}
                            </Button>
                        )}
                    </div>
                </div>

                {stats && <StatStrip stats={stats} />}

            {siteExtensions.dialogs}

            {error && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {(error as ApiError).message ?? `No se pudieron cargar los ${terms.wasteEnabled ? 'sitios' : 'lugares'}.`}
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

            {!isPending && (!sites || sites.length === 0) && (
                <EmptyState
                    title={`Todavía no hay ${terms.wasteEnabled ? 'sitios' : 'lugares'}`}
                    description="Crea el primero para empezar a programar servicios."
                />
            )}

            {!!sites?.length && (
                <>
                <TabsContent value="table">
                    <DataTable
                        columns={columns}
                        data={sites}
                        enableColumnFilters
                        emptyTitle={`Todavía no hay ${terms.wasteEnabled ? 'sitios' : 'lugares'}`}
                        emptyMessage="Crea el primero para empezar a programar servicios."
                    />
                </TabsContent>

                <TabsContent value="cards" className="flex flex-wrap gap-3">
                    {sites.map((site) => {
                        const siteRoutes = routesBySite.get(site.id) ?? [];
                        return (
                            <Card key={site.id} size="sm" className="w-full sm:w-72">
                                <CardHeader className="space-y-0">
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="min-w-0">
                                            <CardTitle className="truncate">{site.name}</CardTitle>
                                            {site.address && (
                                                <CardDescription className="truncate">{site.address}</CardDescription>
                                            )}
                                        </div>
                                        <Badge variant="outline" className={statusBadgeClass(site.active) + ' shrink-0'}>
                                            {site.active ? 'Activo' : 'Inactivo'}
                                        </Badge>
                                    </div>
                                </CardHeader>
                                <CardContent className="flex flex-col gap-2">
                                    {site.schedule?.trim() && renderSchedule(site.schedule)}
                                    <div className="flex flex-wrap gap-1.5">
                                        <Badge variant="outline">
                                            {siteRoutes.length} {siteRoutes.length === 1 ? 'ruta' : 'rutas'}
                                        </Badge>
                                        {!site.requiresUnloadConfirmation && (
                                            <Badge variant="outline">{unloadLabel(site)}</Badge>
                                        )}
                                        {site.capacity != null && (
                                            <Badge variant="outline">Capacidad {site.capacity}</Badge>
                                        )}
                                    </div>
                                </CardContent>
                            </Card>
                        );
                    })}
                </TabsContent>
                </>
            )}
            </Tabs>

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
