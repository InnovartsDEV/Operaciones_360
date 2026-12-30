import { statusBadgeClass } from '@/lib/tone-colors';
import { EmptyState } from '@/components/empty-state';
import { useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Form } from '@repo/shared';
import { Plus, Pencil, Trash2, AlertCircle, LayoutList, ListChecks, SquarePen } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../../../../lib/api-client';
import { usePermissions } from '../../../../lib/permissions';
import { AppLayout } from '../../../../components/AppLayout';
import { FormForm, formsQueryKey } from '../components/FormForm';
import { Button } from '../../../../components/ui/button';
import { Badge } from '../../../../components/ui/badge';
import { Skeleton } from '../../../../components/ui/skeleton';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { Table, TableHeader, TableRow, TableHead, TableCell } from '../../../../components/ui/table';
import { MotionTableBody, MotionTableRow } from '../../../../components/motion-table';
import { DesktopOnly, RecordCard, RecordCardList } from '../../../../components/record-card';
import { rowFade, rowStagger } from '../../../../lib/motion';
import { ResponsiveDialog, ResponsiveDialogContent } from '@/components/responsive-dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '../../../../components/ui/alert-dialog';
import { OfflineOrSkeleton } from '../../../../components/pwa/OfflineOrSkeleton';
import { RowActions } from '../../../../components/row-actions';
import { useOnlineStatus } from '../../../../hooks/use-online-status';

export function FormsPage() {
    const queryClient = useQueryClient();
    const { can } = usePermissions();
    const navigate = useNavigate();
    const isOnline = useOnlineStatus();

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

    const renderFormStatus = (form: Form) =>
        can('form', 'toggleActive') ? (
            <Badge variant="outline" className={statusBadgeClass(form.active)} asChild>
                <button
                    type="button"
                    disabled={toggleActive.isPending}
                    onClick={() => toggleActive.mutate({ id: form.id, active: !form.active })}
                >
                    {form.active ? 'Activo' : 'Inactivo'}
                </button>
            </Badge>
        ) : (
            <Badge variant="outline" className={statusBadgeClass(form.active)}>{form.active ? 'Activo' : 'Inactivo'}</Badge>
        );

    const renderFormActions = (form: Form) => (
        <RowActions
            label="Acciones del formulario"
            items={[
                ...(can('formSubmission', 'create') && form.active
                    ? [
                          {
                              label: 'Responder',
                              icon: SquarePen,
                              onSelect: () =>
                                  navigate({ to: '/forms/$formId/fill', params: { formId: form.id } }),
                          },
                      ]
                    : []),
                ...(can('form', 'manageFields')
                    ? [
                          {
                              label: 'Diseñar',
                              icon: LayoutList,
                              onSelect: () =>
                                  navigate({ to: '/forms/$formId/builder', params: { formId: form.id } }),
                          },
                      ]
                    : []),
                ...(can('formSubmission', 'read')
                    ? [
                          {
                              label: 'Respuestas',
                              icon: ListChecks,
                              onSelect: () =>
                                  navigate({
                                      to: '/forms/$formId/submissions',
                                      params: { formId: form.id },
                                  }),
                          },
                      ]
                    : []),
                ...(can('form', 'update')
                    ? [
                          {
                              label: 'Editar',
                              icon: Pencil,
                              onSelect: () => startEdit(form),
                          },
                      ]
                    : []),
                ...(can('form', 'delete')
                    ? [
                          {
                              label: 'Eliminar',
                              icon: Trash2,
                              destructive: true,
                              onSelect: () => setDeleteTarget(form),
                          },
                      ]
                    : []),
            ]}
        />
    );

    return (
        <AppLayout breadcrumbs={[{ label: 'Inicio', to: '/organizations' }, { label: 'Formularios' }]}>
            <div className="flex flex-wrap items-center justify-between gap-4">
                <h1 className="text-2xl font-semibold text-foreground">Formularios</h1>
                {can('form', 'create') && (
                    <Button disabled={!isOnline} onClick={startCreate}>
                        <Plus />
                        Crear formulario
                    </Button>
                )}
            </div>

            <ResponsiveDialog open={showForm} onOpenChange={setShowForm}>
                <ResponsiveDialogContent size="form" className="sm:max-w-lg">
                    <FormForm form={editingForm ?? undefined} onDone={() => setShowForm(false)} />
                </ResponsiveDialogContent>
            </ResponsiveDialog>

            {listError && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {(listError as ApiError).message ?? 'No se pudieron cargar los formularios.'}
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

            {!isPending && (!forms || forms.length === 0) && (
                <EmptyState
                    title="Todavía no hay formularios"
                    description="Crea tu primer formulario para recopilar información."
                />
            )}

            {!!forms?.length && (
                <RecordCardList>
                    {forms.map((form) => (
                        <RecordCard
                            key={form.id}
                            title={form.name}
                            subtitle={<span className="font-mono text-xs">{form.code}</span>}
                            badge={renderFormStatus(form)}
                            fields={[{ label: 'Descripción', value: form.description ?? '—' }]}
                            actions={renderFormActions(form)}
                        />
                    ))}
                </RecordCardList>
            )}

            {!!forms?.length && (
                <DesktopOnly className="rounded-lg border border-border">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Acciones</TableHead>
                                <TableHead>Código</TableHead>
                                <TableHead>Nombre</TableHead>
                                <TableHead>Descripción</TableHead>
                                <TableHead>Estado</TableHead>
                            </TableRow>
                        </TableHeader>
                        <MotionTableBody variants={rowStagger} initial="hidden" animate="visible">
                            {forms.map((form) => (
                                <MotionTableRow variants={rowFade} key={form.id}>
                                    <TableCell>{renderFormActions(form)}</TableCell>
                                    <TableCell className="font-mono text-xs">{form.code}</TableCell>
                                    <TableCell>{form.name}</TableCell>
                                    <TableCell className="text-muted-foreground">
                                        {form.description ?? '—'}
                                    </TableCell>
                                    <TableCell>{renderFormStatus(form)}</TableCell>
                                </MotionTableRow>
                            ))}
                        </MotionTableBody>
                    </Table>
                </DesktopOnly>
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
