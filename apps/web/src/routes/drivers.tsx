import { useMemo, useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Driver, TransportationCompany } from '@repo/shared';
import { Plus, Pencil, Trash2, AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../lib/api-client';
import { requirePermission } from '../lib/route-guards';
import { usePermissions } from '../lib/permissions';
import { AppLayout } from '../components/AppLayout';
import { DriverForm, driversQueryKey } from '../components/forms/DriverForm';
import { transportationCompaniesQueryKey } from '../components/forms/TransportationCompanyForm';
import { StatStrip } from '../components/StatStrip';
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

export const Route = createFileRoute('/drivers')({
    beforeLoad: async ({ context }) => {
        await requirePermission(context.queryClient, 'driver');
    },
    component: DriversPage,
});

function DriversPage() {
    const queryClient = useQueryClient();
    const { can } = usePermissions();
    const {
        data: drivers,
        isPending,
        error,
    } = useQuery({
        queryKey: driversQueryKey,
        queryFn: () => apiClient.get<Driver[]>('/api/drivers'),
    });

    const { data: companies } = useQuery({
        queryKey: transportationCompaniesQueryKey,
        queryFn: () => apiClient.get<TransportationCompany[]>('/api/transportation-companies'),
    });

    const companyNameById = new Map((companies ?? []).map((c) => [c.id, c.name]));

    const [editingDriver, setEditingDriver] = useState<Driver | null>(null);
    const [showForm, setShowForm] = useState(false);
    const [deleteTarget, setDeleteTarget] = useState<Driver | null>(null);

    const stats = useMemo(() => {
        if (!drivers) return null;
        return [
            { value: drivers.length, label: 'Conductores totales' },
            { value: drivers.filter((d) => d.isActive).length, label: 'Activos' },
            { value: drivers.filter((d) => d.companyId).length, label: 'Con empresa asociada' },
        ];
    }, [drivers]);

    function startCreate() {
        setEditingDriver(null);
        setShowForm(true);
    }

    function startEdit(driver: Driver) {
        setEditingDriver(driver);
        setShowForm(true);
    }

    const remove = useMutation({
        mutationFn: (id: string) => apiClient.delete<Driver>(`/api/drivers/${id}`),
        onSuccess: async () => {
            setDeleteTarget(null);
            toast.success('Conductor eliminado.');
            await queryClient.invalidateQueries({ queryKey: driversQueryKey });
        },
    });

    const toggleActive = useMutation({
        mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
            apiClient.patch<Driver>(`/api/drivers/${id}/active`, { isActive }),
        onSuccess: async () => {
            await queryClient.invalidateQueries({ queryKey: driversQueryKey });
        },
        onError: (error) => {
            toast.error((error as ApiError).message ?? 'No se pudo cambiar el estado.');
        },
    });

    return (
        <AppLayout breadcrumbs={[{ label: 'Inicio', to: '/organizations' }, { label: 'Conductores' }]}>
            <div className="flex items-center justify-between gap-4">
                <h1 className="text-2xl font-semibold text-foreground">Conductores</h1>
                {can('driver', 'create') && (
                    <Button onClick={startCreate}>
                        <Plus />
                        Crear conductor
                    </Button>
                )}
            </div>

            {stats && <StatStrip stats={stats} />}

            <Dialog open={showForm} onOpenChange={setShowForm}>
                <DialogContent className="sm:max-w-lg">
                    <DriverForm
                        driver={editingDriver ?? undefined}
                        companies={companies}
                        onDone={() => setShowForm(false)}
                    />
                </DialogContent>
            </Dialog>

            {error && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {(error as ApiError).message ?? 'No se pudieron cargar los conductores.'}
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

            {!isPending && (!drivers || drivers.length === 0) && (
                <p className="py-8 text-center text-sm text-muted-foreground">Todavía no hay conductores.</p>
            )}

            {!!drivers?.length && (
                <div className="rounded-lg border border-border">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Nombre</TableHead>
                                <TableHead>Documento</TableHead>
                                <TableHead>Contacto</TableHead>
                                <TableHead>Empresa</TableHead>
                                <TableHead>Estado</TableHead>
                                <TableHead className="text-right">Acciones</TableHead>
                            </TableRow>
                        </TableHeader>
                        <MotionTableBody variants={rowStagger} initial="hidden" animate="visible">
                            {drivers.map((driver) => (
                                <MotionTableRow variants={rowFade} key={driver.id}>
                                    <TableCell>{driver.name}</TableCell>
                                    <TableCell className="font-mono text-xs text-muted-foreground">
                                        {driver.typeDocument} {driver.numberDocument}
                                    </TableCell>
                                    <TableCell className="text-muted-foreground">
                                        {driver.email}
                                        {driver.phone ? ` · ${driver.phone}` : ''}
                                    </TableCell>
                                    <TableCell className="text-muted-foreground">
                                        {driver.companyId ? (companyNameById.get(driver.companyId) ?? '—') : '—'}
                                    </TableCell>
                                    <TableCell>
                                        {can('driver', 'toggleActive') ? (
                                            <Badge variant={driver.isActive ? 'default' : 'outline'} asChild>
                                                <button
                                                    type="button"
                                                    disabled={toggleActive.isPending}
                                                    onClick={() =>
                                                        toggleActive.mutate({
                                                            id: driver.id,
                                                            isActive: !driver.isActive,
                                                        })
                                                    }
                                                >
                                                    {driver.isActive ? 'Activo' : 'Inactivo'}
                                                </button>
                                            </Badge>
                                        ) : (
                                            <Badge variant={driver.isActive ? 'default' : 'outline'}>
                                                {driver.isActive ? 'Activo' : 'Inactivo'}
                                            </Badge>
                                        )}
                                    </TableCell>
                                    <TableCell className="text-right">
                                        {can('driver', 'update') && (
                                            <Button variant="ghost" size="icon-sm" onClick={() => startEdit(driver)}>
                                                <Pencil />
                                                <span className="sr-only">Editar</span>
                                            </Button>
                                        )}
                                        {can('driver', 'delete') && (
                                            <Button
                                                variant="ghost"
                                                size="icon-sm"
                                                className="text-destructive hover:text-destructive"
                                                onClick={() => setDeleteTarget(driver)}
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
