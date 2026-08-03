import { useState } from 'react';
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

export const Route = createFileRoute('/scales')({
    beforeLoad: async ({ context }) => {
        await requirePermission(context.queryClient, 'scale');
    },
    component: ScalesPage,
});

function ScalesPage() {
    const queryClient = useQueryClient();
    const { can } = usePermissions();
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

    return (
        <AppLayout breadcrumbs={[{ label: 'Inicio', to: '/organizations' }, { label: 'Básculas' }]}>
            <div className="flex items-center justify-between">
                <h1 className="text-2xl font-semibold text-foreground">Básculas</h1>
                {can('scale', 'create') && (
                    <Button onClick={startCreate}>
                        <Plus />
                        Crear báscula
                    </Button>
                )}
            </div>

            <Dialog open={showForm} onOpenChange={setShowForm}>
                <DialogContent className="sm:max-w-lg">
                    <ScaleForm
                        scale={editingScale ?? undefined}
                        disposalSites={disposalSites}
                        onDone={() => setShowForm(false)}
                    />
                </DialogContent>
            </Dialog>

            {error && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {(error as ApiError).message ?? 'No se pudieron cargar las básculas.'}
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

            {!isPending && (!scales || scales.length === 0) && (
                <p className="py-8 text-center text-sm text-muted-foreground">Todavía no hay básculas.</p>
            )}

            {!!scales?.length && (
                <div className="rounded-lg border border-border">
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
                                    <TableCell>
                                        {can('scale', 'toggleActive') ? (
                                            <Badge variant={scale.active ? 'default' : 'outline'} asChild>
                                                <button
                                                    type="button"
                                                    disabled={toggleActive.isPending}
                                                    onClick={() =>
                                                        toggleActive.mutate({ id: scale.id, active: !scale.active })
                                                    }
                                                >
                                                    {scale.active ? 'Activa' : 'Inactiva'}
                                                </button>
                                            </Badge>
                                        ) : (
                                            <Badge variant={scale.active ? 'default' : 'outline'}>
                                                {scale.active ? 'Activa' : 'Inactiva'}
                                            </Badge>
                                        )}
                                    </TableCell>
                                    <TableCell className="text-right">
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
