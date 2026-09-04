import { useMemo, useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Zone } from '@repo/shared';
import { Plus, Pencil, Trash2, AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../lib/api-client';
import { requirePermission } from '../lib/route-guards';
import { usePermissions } from '../lib/permissions';
import { AppLayout } from '../components/AppLayout';
import { ZoneForm, zonesQueryKey } from '../components/forms/ZoneForm';
import { ZoneHierarchy } from '../components/ZoneHierarchy';
import { StatStrip } from '../components/StatStrip';
import { Button } from '../components/ui/button';
import { Badge } from '../components/ui/badge';
import { Skeleton } from '../components/ui/skeleton';
import { Alert, AlertDescription } from '../components/ui/alert';
import { Table, TableHeader, TableRow, TableHead, TableCell } from '../components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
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

export const Route = createFileRoute('/zones')({
    beforeLoad: async ({ context }) => {
        await requirePermission(context.queryClient, 'zone');
    },
    component: ZonesPage,
});

function ZonesPage() {
    const queryClient = useQueryClient();
    const { can } = usePermissions();
    const {
        data: zones,
        isPending,
        error,
    } = useQuery({
        queryKey: zonesQueryKey,
        queryFn: () => apiClient.get<Zone[]>('/api/zones'),
    });

    const [view, setView] = useState<'table' | 'hierarchy'>('table');
    const [editingZone, setEditingZone] = useState<Zone | null>(null);
    const [showForm, setShowForm] = useState(false);
    const [deleteTarget, setDeleteTarget] = useState<Zone | null>(null);

    const stats = useMemo(() => {
        if (!zones) return null;
        const parentIds = new Set(zones.map((z) => z.parentId).filter((id): id is string => !!id));
        return [
            { value: zones.length, label: 'Zonas totales' },
            { value: zones.filter((z) => z.active).length, label: 'Activas' },
            { value: parentIds.size, label: 'Con sub-zonas' },
        ];
    }, [zones]);

    function startCreate() {
        setEditingZone(null);
        setShowForm(true);
    }

    function startEdit(zone: Zone) {
        setEditingZone(zone);
        setShowForm(true);
    }

    const remove = useMutation({
        mutationFn: (id: string) => apiClient.delete<Zone>(`/api/zones/${id}`),
        onSuccess: async () => {
            setDeleteTarget(null);
            toast.success('Zona eliminada.');
            await queryClient.invalidateQueries({ queryKey: zonesQueryKey });
        },
    });

    const toggleActive = useMutation({
        mutationFn: ({ id, active }: { id: string; active: boolean }) =>
            apiClient.patch<Zone>(`/api/zones/${id}/active`, { active }),
        onSuccess: async () => {
            await queryClient.invalidateQueries({ queryKey: zonesQueryKey });
        },
        onError: (error) => {
            toast.error((error as ApiError).message ?? 'No se pudo cambiar el estado.');
        },
    });

    return (
        <AppLayout breadcrumbs={[{ label: 'Inicio', to: '/organizations' }, { label: 'Zonas' }]}>
            <Tabs value={view} onValueChange={(value) => setView(value as 'table' | 'hierarchy')} className="contents">
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <h1 className="text-2xl font-semibold text-foreground">Zonas y sectores</h1>
                    <div className="flex items-center gap-2">
                        <TabsList variant="line">
                            <TabsTrigger value="table">Tabla</TabsTrigger>
                            <TabsTrigger value="hierarchy">Jerarquía</TabsTrigger>
                        </TabsList>
                        {can('zone', 'create') && (
                            <Button onClick={startCreate}>
                                <Plus />
                                Crear zona
                            </Button>
                        )}
                    </div>
                </div>

                {stats && <StatStrip stats={stats} />}

                <Dialog open={showForm} onOpenChange={setShowForm}>
                    <DialogContent className="sm:max-w-lg">
                        <ZoneForm zone={editingZone ?? undefined} zones={zones} onDone={() => setShowForm(false)} />
                    </DialogContent>
                </Dialog>

                {error && (
                    <Alert variant="destructive">
                        <AlertCircle />
                        <AlertDescription>
                            {(error as ApiError).message ?? 'No se pudieron cargar las zonas.'}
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

                {!isPending && (!zones || zones.length === 0) && (
                    <p className="py-8 text-center text-sm text-muted-foreground">Todavía no hay zonas.</p>
                )}

                {!!zones?.length && (
                    <>
                        <TabsContent value="hierarchy">
                            <ZoneHierarchy zones={zones} />
                        </TabsContent>

                        <TabsContent value="table">
                            <div className="rounded-lg border border-border">
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Código</TableHead>
                                            <TableHead>Nombre</TableHead>
                                            <TableHead>Descripción</TableHead>
                                            <TableHead>Estado</TableHead>
                                            <TableHead className="text-right">Acciones</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <MotionTableBody variants={rowStagger} initial="hidden" animate="visible">
                                        {zones.map((zone) => (
                                            <MotionTableRow variants={rowFade} key={zone.id}>
                                                <TableCell className="font-mono text-xs">{zone.code}</TableCell>
                                                <TableCell>{zone.name}</TableCell>
                                                <TableCell className="text-muted-foreground">
                                                    {zone.description ?? '—'}
                                                </TableCell>
                                                <TableCell>
                                                    {can('zone', 'toggleActive') ? (
                                                        <Badge variant={zone.active ? 'default' : 'outline'} asChild>
                                                            <button
                                                                type="button"
                                                                disabled={toggleActive.isPending}
                                                                onClick={() =>
                                                                    toggleActive.mutate({ id: zone.id, active: !zone.active })
                                                                }
                                                            >
                                                                {zone.active ? 'Activa' : 'Inactiva'}
                                                            </button>
                                                        </Badge>
                                                    ) : (
                                                        <Badge variant={zone.active ? 'default' : 'outline'}>
                                                            {zone.active ? 'Activa' : 'Inactiva'}
                                                        </Badge>
                                                    )}
                                                </TableCell>
                                                <TableCell className="text-right">
                                                    {can('zone', 'update') && (
                                                        <Button variant="ghost" size="icon-sm" onClick={() => startEdit(zone)}>
                                                            <Pencil />
                                                            <span className="sr-only">Editar</span>
                                                        </Button>
                                                    )}
                                                    {can('zone', 'delete') && (
                                                        <Button
                                                            variant="ghost"
                                                            size="icon-sm"
                                                            className="text-destructive hover:text-destructive"
                                                            onClick={() => setDeleteTarget(zone)}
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
                        </TabsContent>
                    </>
                )}
            </Tabs>

            <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>¿Eliminar {deleteTarget?.name}?</AlertDialogTitle>
                        <AlertDialogDescription>
                            Esta acción no se puede deshacer. Sus sub-zonas quedan sin zona padre.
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
