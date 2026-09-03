import { useMemo, useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { TransportationCompany } from '@repo/shared';
import { Plus, Pencil, Trash2, AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../lib/api-client';
import { requirePermission } from '../lib/route-guards';
import { usePermissions } from '../lib/permissions';
import { AppLayout } from '../components/AppLayout';
import { TransportationCompanyForm, schedulingKeys } from '../features/scheduling';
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

export const Route = createFileRoute('/transportation-companies')({
    beforeLoad: async ({ context }) => {
        await requirePermission(context.queryClient, 'transportationCompany');
    },
    component: TransportationCompaniesPage,
});

function TransportationCompaniesPage() {
    const queryClient = useQueryClient();
    const { can } = usePermissions();
    const {
        data: companies,
        isPending,
        error,
    } = useQuery({
        queryKey: schedulingKeys.transportationCompanies(),
        queryFn: () => apiClient.get<TransportationCompany[]>('/api/transportation-companies'),
    });

    const [editingCompany, setEditingCompany] = useState<TransportationCompany | null>(null);
    const [showForm, setShowForm] = useState(false);
    const [deleteTarget, setDeleteTarget] = useState<TransportationCompany | null>(null);

    const stats = useMemo(() => {
        if (!companies) return null;
        return [
            { value: companies.length, label: 'Empresas totales' },
            { value: companies.filter((c) => c.isActive).length, label: 'Activas' },
        ];
    }, [companies]);

    function startCreate() {
        setEditingCompany(null);
        setShowForm(true);
    }

    function startEdit(company: TransportationCompany) {
        setEditingCompany(company);
        setShowForm(true);
    }

    const remove = useMutation({
        mutationFn: (id: string) =>
            apiClient.delete<TransportationCompany>(`/api/transportation-companies/${id}`),
        onSuccess: async () => {
            setDeleteTarget(null);
            toast.success('Empresa de transporte eliminada.');
            await queryClient.invalidateQueries({ queryKey: schedulingKeys.transportationCompanies() });
        },
    });

    const toggleActive = useMutation({
        mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
            apiClient.patch<TransportationCompany>(`/api/transportation-companies/${id}/active`, {
                isActive,
            }),
        onSuccess: async () => {
            await queryClient.invalidateQueries({ queryKey: schedulingKeys.transportationCompanies() });
        },
        onError: (error) => {
            toast.error((error as ApiError).message ?? 'No se pudo cambiar el estado.');
        },
    });

    return (
        <AppLayout
            breadcrumbs={[
                { label: 'Inicio', to: '/organizations' },
                { label: 'Empresas de transporte' },
            ]}
        >
            <div className="flex items-center justify-between gap-4">
                <h1 className="text-2xl font-semibold text-foreground">Empresas de transporte</h1>
                {can('transportationCompany', 'create') && (
                    <Button onClick={startCreate}>
                        <Plus />
                        Crear empresa
                    </Button>
                )}
            </div>

            {stats && <StatStrip stats={stats} />}

            <Dialog open={showForm} onOpenChange={setShowForm}>
                <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
                    <TransportationCompanyForm
                        company={editingCompany ?? undefined}
                        onDone={() => setShowForm(false)}
                    />
                </DialogContent>
            </Dialog>

            {error && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {(error as ApiError).message ?? 'No se pudieron cargar las empresas de transporte.'}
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

            {!isPending && (!companies || companies.length === 0) && (
                <p className="py-8 text-center text-sm text-muted-foreground">
                    Todavía no hay empresas de transporte.
                </p>
            )}

            {!!companies?.length && (
                <div className="rounded-lg border border-border">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Nombre</TableHead>
                                <TableHead>Documento</TableHead>
                                <TableHead>Ciudad</TableHead>
                                <TableHead>Contacto</TableHead>
                                <TableHead>Estado</TableHead>
                                <TableHead className="text-right">Acciones</TableHead>
                            </TableRow>
                        </TableHeader>
                        <MotionTableBody variants={rowStagger} initial="hidden" animate="visible">
                            {companies.map((company) => (
                                <MotionTableRow variants={rowFade} key={company.id}>
                                    <TableCell>{company.name}</TableCell>
                                    <TableCell className="font-mono text-xs text-muted-foreground">
                                        {company.typeDocument} {company.numberDocument}
                                    </TableCell>
                                    <TableCell className="text-muted-foreground">{company.city}</TableCell>
                                    <TableCell className="text-muted-foreground">
                                        {company.emails[0]?.email ?? '—'}
                                        {company.phones[0]?.phone ? ` · ${company.phones[0].phone}` : ''}
                                    </TableCell>
                                    <TableCell>
                                        {can('transportationCompany', 'toggleActive') ? (
                                            <Badge variant={company.isActive ? 'default' : 'outline'} asChild>
                                                <button
                                                    type="button"
                                                    disabled={toggleActive.isPending}
                                                    onClick={() =>
                                                        toggleActive.mutate({
                                                            id: company.id,
                                                            isActive: !company.isActive,
                                                        })
                                                    }
                                                >
                                                    {company.isActive ? 'Activa' : 'Inactiva'}
                                                </button>
                                            </Badge>
                                        ) : (
                                            <Badge variant={company.isActive ? 'default' : 'outline'}>
                                                {company.isActive ? 'Activa' : 'Inactiva'}
                                            </Badge>
                                        )}
                                    </TableCell>
                                    <TableCell className="text-right">
                                        {can('transportationCompany', 'update') && (
                                            <Button variant="ghost" size="icon-sm" onClick={() => startEdit(company)}>
                                                <Pencil />
                                                <span className="sr-only">Editar</span>
                                            </Button>
                                        )}
                                        {can('transportationCompany', 'delete') && (
                                            <Button
                                                variant="ghost"
                                                size="icon-sm"
                                                className="text-destructive hover:text-destructive"
                                                onClick={() => setDeleteTarget(company)}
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
