import { useMemo, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { DisposalSite, FixedRoute } from '@repo/shared';
import { Plus, Pencil, Trash2, AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../../../../lib/api-client';
import { usePermissions } from '../../../../lib/permissions';
import { useBusinessTerms } from '../../../../lib/business-terms';
import { AppLayout } from '../../../../components/AppLayout';
import { disposalSitesQueryKey } from '../components/DisposalSiteForm';
import { schedulingKeys } from '../../scheduling';
import { StatStrip } from '../../../../components/StatStrip';
import { Button } from '../../../../components/ui/button';
import { Badge } from '../../../../components/ui/badge';
import { Skeleton } from '../../../../components/ui/skeleton';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { Table, TableHeader, TableRow, TableHead, TableCell } from '../../../../components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../../../../components/ui/tabs';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../../../components/ui/card';
import { MotionTableBody, MotionTableRow } from '../../../../components/motion-table';
import { DesktopOnly, RecordCard, RecordCardList } from '../../../../components/record-card';
import { rowFade, rowStagger } from '../../../../lib/motion';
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
            { value: sites.length, label: terms.wasteEnabled ? 'Sitios totales' : 'Lugares totales' },
            { value: sites.filter((s) => s.active).length, label: 'Activos' },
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
            <Badge variant={site.active ? 'default' : 'outline'} asChild>
                <button
                    type="button"
                    disabled={toggleActive.isPending}
                    onClick={() => toggleActive.mutate({ id: site.id, active: !site.active })}
                >
                    {site.active ? 'Activo' : 'Inactivo'}
                </button>
            </Badge>
        ) : (
            <Badge variant={site.active ? 'default' : 'outline'}>{site.active ? 'Activo' : 'Inactivo'}</Badge>
        );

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
                <p className="py-8 text-center text-sm text-muted-foreground">Todavía no hay {terms.wasteEnabled ? 'sitios' : 'lugares'}.</p>
            )}

            {!!sites?.length && (
                <>
                <TabsContent value="table">
                <RecordCardList>
                    {sites.map((site) => (
                        <RecordCard
                            key={site.id}
                            title={site.name}
                            subtitle={<span className="font-mono text-xs">{site.code}</span>}
                            badge={renderSiteStatus(site)}
                            fields={[
                                { label: 'Dirección', value: site.address ?? '—' },
                                { label: 'Horario', value: site.schedule ?? '—' },
                                { label: 'Capacidad', value: site.capacity ?? '—' },
                                { label: 'Descarga', value: unloadLabel(site) },
                            ]}
                            actions={renderSiteActions(site)}
                        />
                    ))}
                </RecordCardList>
                <DesktopOnly className="rounded-lg border border-border">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Acciones</TableHead>
                                <TableHead>Código</TableHead>
                                <TableHead>Nombre</TableHead>
                                <TableHead>Dirección</TableHead>
                                <TableHead>Horario</TableHead>
                                <TableHead>Capacidad</TableHead>
                                <TableHead>Descarga</TableHead>
                                <TableHead>Estado</TableHead>
                            </TableRow>
                        </TableHeader>
                        <MotionTableBody variants={rowStagger} initial="hidden" animate="visible">
                            {sites.map((site) => (
                                <MotionTableRow variants={rowFade} key={site.id}>
                                    <TableCell>{renderSiteActions(site)}</TableCell>
                                    <TableCell className="font-mono text-xs">{site.code}</TableCell>
                                    <TableCell>{site.name}</TableCell>
                                    <TableCell className="text-muted-foreground">{site.address ?? '—'}</TableCell>
                                    <TableCell className="text-muted-foreground">{site.schedule ?? '—'}</TableCell>
                                    <TableCell className="text-muted-foreground">
                                        {site.capacity ?? '—'}
                                    </TableCell>
                                    <TableCell className="text-muted-foreground">{unloadLabel(site)}</TableCell>
                                    <TableCell>{renderSiteStatus(site)}</TableCell>
                                </MotionTableRow>
                            ))}
                        </MotionTableBody>
                    </Table>
                </DesktopOnly>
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
                                        <Badge variant={site.active ? 'default' : 'outline'} className="shrink-0">
                                            {site.active ? 'Activo' : 'Inactivo'}
                                        </Badge>
                                    </div>
                                </CardHeader>
                                <CardContent className="flex flex-col gap-2">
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
