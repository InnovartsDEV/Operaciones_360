import { useState } from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Form } from '@repo/shared';
import { Plus, Pencil, Trash2, AlertCircle, LayoutList, ListChecks, SquarePen } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../lib/api-client';
import { requirePermission } from '../lib/route-guards';
import { usePermissions } from '../lib/permissions';
import { AppLayout } from '../components/AppLayout';
import { FormForm, formsQueryKey } from '../components/forms/FormForm';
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

export const Route = createFileRoute('/forms')({
    beforeLoad: async ({ context }) => {
        await requirePermission(context.queryClient, ['form', 'formSubmission']);
    },
    component: FormsPage,
});

function FormsPage() {
    const queryClient = useQueryClient();
    const { can } = usePermissions();

    const {
        data: forms,
        isPending,
        error: listError,
    } = useQuery({
        queryKey: formsQueryKey,
        queryFn: () => apiClient.get<Form[]>('/api/forms'),
    });

    const [editingForm, setEditingForm] = useState<Form | null>(null);
    const [showForm, setShowForm] = useState(false);
    const [deleteTarget, setDeleteTarget] = useState<Form | null>(null);

    function startCreate() {
        setEditingForm(null);
        setShowForm(true);
    }

    function startEdit(form: Form) {
        setEditingForm(form);
        setShowForm(true);
    }

    const remove = useMutation({
        mutationFn: (id: string) => apiClient.delete<Form>(`/api/forms/${id}`),
        onSuccess: async () => {
            setDeleteTarget(null);
            toast.success('Formulario eliminado.');
            await queryClient.invalidateQueries({ queryKey: formsQueryKey });
        },
    });

    const toggleActive = useMutation({
        mutationFn: ({ id, active }: { id: string; active: boolean }) =>
            apiClient.patch<Form>(`/api/forms/${id}/active`, { active }),
        onSuccess: async () => {
            await queryClient.invalidateQueries({ queryKey: formsQueryKey });
        },
        onError: (error) => {
            toast.error((error as ApiError).message ?? 'No se pudo cambiar el estado.');
        },
    });

    return (
        <AppLayout breadcrumbs={[{ label: 'Inicio', to: '/organizations' }, { label: 'Formularios' }]}>
            <div className="flex items-center justify-between gap-4">
                <h1 className="text-2xl font-semibold text-foreground">Formularios</h1>
                {can('form', 'create') && (
                    <Button onClick={startCreate}>
                        <Plus />
                        Crear formulario
                    </Button>
                )}
            </div>

            <Dialog open={showForm} onOpenChange={setShowForm}>
                <DialogContent className="sm:max-w-lg">
                    <FormForm form={editingForm ?? undefined} onDone={() => setShowForm(false)} />
                </DialogContent>
            </Dialog>

            {listError && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {(listError as ApiError).message ?? 'No se pudieron cargar los formularios.'}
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

            {!isPending && (!forms || forms.length === 0) && (
                <p className="py-8 text-center text-sm text-muted-foreground">Todavía no hay formularios.</p>
            )}

            {!!forms?.length && (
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
                            {forms.map((form) => (
                                <MotionTableRow variants={rowFade} key={form.id}>
                                    <TableCell className="font-mono text-xs">{form.code}</TableCell>
                                    <TableCell>{form.name}</TableCell>
                                    <TableCell className="text-muted-foreground">
                                        {form.description ?? '—'}
                                    </TableCell>
                                    <TableCell>
                                        {can('form', 'toggleActive') ? (
                                            <Badge variant={form.active ? 'default' : 'outline'} asChild>
                                                <button
                                                    type="button"
                                                    disabled={toggleActive.isPending}
                                                    onClick={() =>
                                                        toggleActive.mutate({ id: form.id, active: !form.active })
                                                    }
                                                >
                                                    {form.active ? 'Activo' : 'Inactivo'}
                                                </button>
                                            </Badge>
                                        ) : (
                                            <Badge variant={form.active ? 'default' : 'outline'}>
                                                {form.active ? 'Activo' : 'Inactivo'}
                                            </Badge>
                                        )}
                                    </TableCell>
                                    <TableCell className="text-right">
                                        {can('formSubmission', 'create') && form.active && (
                                            <Button variant="ghost" size="icon-sm" asChild>
                                                <Link to="/forms/$formId/fill" params={{ formId: form.id }}>
                                                    <SquarePen />
                                                    <span className="sr-only">Responder</span>
                                                </Link>
                                            </Button>
                                        )}
                                        {can('form', 'manageFields') && (
                                            <Button variant="ghost" size="icon-sm" asChild>
                                                <Link to="/forms/$formId/builder" params={{ formId: form.id }}>
                                                    <LayoutList />
                                                    <span className="sr-only">Diseñar</span>
                                                </Link>
                                            </Button>
                                        )}
                                        {can('formSubmission', 'read') && (
                                            <Button variant="ghost" size="icon-sm" asChild>
                                                <Link to="/forms/$formId/submissions" params={{ formId: form.id }}>
                                                    <ListChecks />
                                                    <span className="sr-only">Respuestas</span>
                                                </Link>
                                            </Button>
                                        )}
                                        {can('form', 'update') && (
                                            <Button variant="ghost" size="icon-sm" onClick={() => startEdit(form)}>
                                                <Pencil />
                                                <span className="sr-only">Editar</span>
                                            </Button>
                                        )}
                                        {can('form', 'delete') && (
                                            <Button
                                                variant="ghost"
                                                size="icon-sm"
                                                className="text-destructive hover:text-destructive"
                                                onClick={() => setDeleteTarget(form)}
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
                            Esta acción no se puede deshacer. Se eliminarán sus campos y sus respuestas dejarán de
                            ser accesibles.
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
