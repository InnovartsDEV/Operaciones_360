import { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { DisposalSite } from '@repo/shared';
import { Plus, Pencil, Trash2, AlertCircle, Settings2 } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../lib/api-client';
import { requirePermission } from '../lib/route-guards';
import { usePermissions } from '../lib/permissions';
import { AppLayout } from '../components/AppLayout';
import { DisposalSiteForm, disposalSitesQueryKey } from '../components/forms/DisposalSiteForm';
import { SiteWasteTypesDialog } from '../components/forms/SiteWasteTypesDialog';
import { Button } from '../components/ui/button';
import { Badge } from '../components/ui/badge';
import { Skeleton } from '../components/ui/skeleton';
import { Alert, AlertDescription } from '../components/ui/alert';
import { Table, TableHeader, TableRow, TableHead, TableCell } from '../components/ui/table';
import { MotionTableBody, MotionTableRow } from '../components/motion-table';
import { rowFade, rowStagger } from '../lib/motion';
import { Dialog, DialogContent } from '../components/ui/dialog';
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

export const Route = createFileRoute('/disposal-sites')({
    beforeLoad: async ({ context }) => {
        await requirePermission(context.queryClient, 'disposalSite');
    },
    component: DisposalSitesPage,
});

function DisposalSitesPage() {
    const queryClient = useQueryClient();
    const { can } = usePermissions();
    const {
        data: sites,
        isPending,
        error,
    } = useQuery({
        queryKey: disposalSitesQueryKey,
        queryFn: () => apiClient.get<DisposalSite[]>('/api/disposal-sites'),
    });

    const [editingSite, setEditingSite] = useState<DisposalSite | null>(null);
    const [showForm, setShowForm] = useState(false);
    const [deleteTarget, setDeleteTarget] = useState<DisposalSite | null>(null);
    const [wasteTypesTarget, setWasteTypesTarget] = useState<DisposalSite | null>(null);

    function startCreate() {
        setEditingSite(null);
        setShowForm(true);
    }

    function startEdit(site: DisposalSite) {
        setEditingSite(site);
        setShowForm(true);
    }

    const remove = useMutation({
        mutationFn: (id: string) => apiClient.delete<DisposalSite>(`/api/disposal-sites/${id}`),
        onSuccess: async () => {
            setDeleteTarget(null);
            toast.success('Sitio eliminado.');
            await queryClient.invalidateQueries({ queryKey: disposalSitesQueryKey });
        },
    });

    const toggleActive = useMutation({
        mutationFn: ({ id, active }: { id: string; active: boolean }) =>
            apiClient.patchWithMeta<DisposalSite>(`/api/disposal-sites/${id}/active`, { active }),
        onSuccess: async ({ meta }) => {
            await queryClient.invalidateQueries({ queryKey: disposalSitesQueryKey });
            if (meta?.warning) {
                toast.warning(meta.warning);
            }
        },
        onError: (error) => {
            toast.error((error as ApiError).message ?? 'No se pudo cambiar el estado.');
        },
    });

    return (
        <AppLayout breadcrumbs={[{ label: 'Inicio', to: '/organizations' }, { label: 'Celdas de disposición' }]}>
            <div className="flex items-center justify-between">
                <h1 className="text-2xl font-semibold text-foreground">Celdas de disposición final</h1>
                {can('disposalSite', 'create') && (
                    <Button onClick={startCreate}>
                        <Plus />
                        Crear sitio
                    </Button>
                )}
            </div>

            <Dialog open={showForm} onOpenChange={setShowForm}>
                <DialogContent className="sm:max-w-lg">
                    <DisposalSiteForm site={editingSite ?? undefined} onDone={() => setShowForm(false)} />
                </DialogContent>
            </Dialog>

            {wasteTypesTarget && (
                <SiteWasteTypesDialog
                    site={wasteTypesTarget}
                    onClose={() => setWasteTypesTarget(null)}
                />
            )}

            {error && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {(error as ApiError).message ?? 'No se pudieron cargar los sitios.'}
                    </AlertDescription>
                </Alert>
            )}

            {isPending && (
                <div className="flex flex-col gap-2">
                    <Skeleton className="h-10 w-full" />
                    <Skeleton className="h-10 w-full" />
                    <Skeleton className="h-10 w-full" />
                </div>
            )}

            {!isPending && (!sites || sites.length === 0) && (
                <p className="py-8 text-center text-sm text-muted-foreground">Todavía no hay sitios.</p>
            )}

            {!!sites?.length && (
                <div className="rounded-lg border border-border">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Código</TableHead>
                                <TableHead>Nombre</TableHead>
                                <TableHead>Dirección</TableHead>
                                <TableHead>Horario</TableHead>
                                <TableHead>Capacidad</TableHead>
                                <TableHead>Tipos de residuo</TableHead>
                                <TableHead>Estado</TableHead>
                                <TableHead className="text-right">Acciones</TableHead>
                            </TableRow>
                        </TableHeader>
                        <MotionTableBody variants={rowStagger} initial="hidden" animate="visible">
                            {sites.map((site) => (
                                <MotionTableRow variants={rowFade} key={site.id}>
                                    <TableCell className="font-mono text-xs">{site.code}</TableCell>
                                    <TableCell>{site.name}</TableCell>
                                    <TableCell className="text-muted-foreground">{site.address ?? '—'}</TableCell>
                                    <TableCell className="text-muted-foreground">{site.schedule ?? '—'}</TableCell>
                                    <TableCell className="text-muted-foreground">
                                        {site.capacity ?? '—'}
                                    </TableCell>
                                    <TableCell>
                                        {site.wasteTypes && site.wasteTypes.length > 0 ? (
                                            <div className="flex max-w-56 flex-wrap gap-1">
                                                {site.wasteTypes.map((link) => (
                                                    <Badge key={link.id} variant="secondary" className="font-normal">
                                                        {link.wasteType.name}
                                                    </Badge>
                                                ))}
                                            </div>
                                        ) : (
                                            <span className="text-muted-foreground">—</span>
                                        )}
                                    </TableCell>
                                    <TableCell>
                                        {can('disposalSite', 'toggleActive') ? (
                                            <Badge variant={site.active ? 'default' : 'outline'} asChild>
                                                <button
                                                    type="button"
                                                    disabled={toggleActive.isPending}
                                                    onClick={() =>
                                                        toggleActive.mutate({ id: site.id, active: !site.active })
                                                    }
                                                >
                                                    {site.active ? 'Activo' : 'Inactivo'}
                                                </button>
                                            </Badge>
                                        ) : (
                                            <Badge variant={site.active ? 'default' : 'outline'}>
                                                {site.active ? 'Activo' : 'Inactivo'}
                                            </Badge>
                                        )}
                                    </TableCell>
                                    <TableCell className="text-right">
                                        {can('disposalSite', 'assignWasteType') && (
                                            <Button
                                                variant="ghost"
                                                size="icon-sm"
                                                onClick={() => setWasteTypesTarget(site)}
                                            >
                                                <Settings2 />
                                                <span className="sr-only">Tipos de residuo</span>
                                            </Button>
                                        )}
                                        {can('disposalSite', 'update') && (
                                            <Button variant="ghost" size="icon-sm" onClick={() => startEdit(site)}>
                                                <Pencil />
                                                <span className="sr-only">Editar</span>
                                            </Button>
                                        )}
                                        {can('disposalSite', 'delete') && (
                                            <Button
                                                variant="ghost"
                                                size="icon-sm"
                                                className="text-destructive hover:text-destructive"
                                                onClick={() => setDeleteTarget(site)}
                                            >
                                                <Trash2 />
                                                <span className="sr-only">Eliminar</span>
                                            </Button>
                                        )}
                                    </TableCell>
                                </MotionTableRow>
                            ))}
                        </MotionTableBody>
                    </Table>
                </div>
            )}

            <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>¿Eliminar {deleteTarget?.name}?</AlertDialogTitle>
                        <AlertDialogDescription>
                            Esta acción no se puede deshacer. Las básculas asignadas a este sitio quedarán
                            apuntando a un sitio eliminado.
                        </AlertDialogDescription>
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
