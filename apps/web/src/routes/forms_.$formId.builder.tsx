import { useState } from 'react';
import { createFileRoute, redirect } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { CreateFormField, Form, FormField, FormVersion } from '@repo/shared';
import { AlertCircle, FileText, Lock, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../lib/api-client';
import { requirePermission } from '../lib/route-guards';
import { usePermissions } from '../lib/permissions';
import { AppLayout } from '../components/AppLayout';
import { Alert, AlertDescription } from '../components/ui/alert';
import { Skeleton } from '../components/ui/skeleton';
import { Button } from '../components/ui/button';
import { Badge } from '../components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import { FieldList } from '../components/form-builder/FieldList';
import { FieldEditorDialog } from '../components/form-builder/FieldEditorDialog';
import { FormRenderer } from '../components/form-renderer/FormRenderer';
import { formsQueryKey } from '../components/forms/FormForm';
import { OfflineOrSkeleton } from '../components/pwa/OfflineOrSkeleton';
import { isBrowserOffline } from '../lib/offline';

type FormDetail = Form & {
    editingVersion: FormVersion | null;
    isLatestPublished: boolean;
    hasPublishedVersion: boolean;
};

export const Route = createFileRoute('/forms_/$formId/builder')({
    beforeLoad: async ({ context }) => {
        if (isBrowserOffline()) throw redirect({ to: '/forms' });
        await requirePermission(context.queryClient, 'form', 'manageFields');
    },
    component: FormBuilderPage,
});

function formDetailQueryKey(formId: string) {
    return [...formsQueryKey, formId] as const;
}

function FormBuilderPage() {
    const { formId } = Route.useParams();
    const queryClient = useQueryClient();
    const { can } = usePermissions();

    const { data: form, isPending, error } = useQuery({
        queryKey: formDetailQueryKey(formId),
        queryFn: () => apiClient.get<FormDetail>(`/api/forms/${formId}`),
    });

    const [editingField, setEditingField] = useState<FormField | undefined>(undefined);
    const [showFieldDialog, setShowFieldDialog] = useState(false);

    function invalidate() {
        return queryClient.invalidateQueries({ queryKey: formDetailQueryKey(formId) });
    }

    const startDraft = useMutation({
        mutationFn: () => apiClient.post<FormVersion>(`/api/forms/${formId}/draft`),
        onSuccess: async () => {
            await invalidate();
        },
        onError: (err) => toast.error((err as ApiError).message ?? 'No se pudo crear el borrador.'),
    });

    const publish = useMutation({
        mutationFn: () => apiClient.post<FormVersion>(`/api/forms/${formId}/publish`),
        onSuccess: async () => {
            toast.success('Formulario publicado.');
            await invalidate();
        },
        onError: (err) => toast.error((err as ApiError).message ?? 'No se pudo publicar el formulario.'),
    });

    const versionId = form?.editingVersion?.id;

    const saveField = useMutation({
        mutationFn: (dto: CreateFormField) =>
            editingField
                ? apiClient.patch<FormField>(
                      `/api/forms/${formId}/versions/${versionId}/fields/${editingField.id}`,
                      dto,
                  )
                : apiClient.post<FormField>(`/api/forms/${formId}/versions/${versionId}/fields`, dto),
        onSuccess: async () => {
            toast.success(editingField ? 'Campo actualizado.' : 'Campo agregado.');
            setShowFieldDialog(false);
            await invalidate();
        },
    });

    const deleteField = useMutation({
        mutationFn: (fieldId: string) =>
            apiClient.delete<void>(`/api/forms/${formId}/versions/${versionId}/fields/${fieldId}`),
        onSuccess: async () => {
            toast.success('Campo eliminado.');
            await invalidate();
        },
        onError: (err) => toast.error((err as ApiError).message ?? 'No se pudo eliminar el campo.'),
    });

    const reorderFields = useMutation({
        mutationFn: (fieldIds: string[]) =>
            apiClient.patch<FormField[]>(`/api/forms/${formId}/versions/${versionId}/fields/reorder`, {
                fieldIds,
            }),
        onSuccess: async () => {
            await invalidate();
        },
        onError: (err) => toast.error((err as ApiError).message ?? 'No se pudo reordenar los campos.'),
    });

    function startAddField() {
        setEditingField(undefined);
        setShowFieldDialog(true);
    }

    function startEditField(field: FormField) {
        setEditingField(field);
        setShowFieldDialog(true);
    }

    const fields = form?.editingVersion?.fields ?? [];
    const locked = !!form?.isLatestPublished;
    const canManage = can('form', 'manageFields');
    const canPublish = can('form', 'publish');

    return (
        <AppLayout
            breadcrumbs={[
                { label: 'Inicio', to: '/organizations' },
                { label: 'Formularios', to: '/forms' },
                { label: form?.name ?? 'Diseñar formulario' },
            ]}
        >
            {isPending && (
                <OfflineOrSkeleton>
                    <div className="flex flex-col gap-2">
                        <Skeleton className="h-10 w-full" />
                        <Skeleton className="h-32 w-full" />
                    </div>
                </OfflineOrSkeleton>
            )}

            {!!error && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {(error as ApiError).message ?? 'No se pudo cargar el formulario.'}
                    </AlertDescription>
                </Alert>
            )}

            {form && (
                <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
                    <header className="flex flex-wrap items-center justify-between gap-4">
                        <div className="flex flex-col gap-1">
                            <div className="flex items-center gap-2">
                                <h1 className="text-2xl font-semibold text-foreground">{form.name}</h1>
                                <Badge variant={form.hasPublishedVersion ? 'default' : 'outline'}>
                                    {form.hasPublishedVersion ? 'Publicado' : 'Borrador'}
                                </Badge>
                            </div>
                            {form.description && (
                                <p className="text-sm text-muted-foreground">{form.description}</p>
                            )}
                        </div>
                        {canPublish && !locked && (
                            <Button onClick={() => publish.mutate()} disabled={publish.isPending || fields.length === 0}>
                                {publish.isPending ? 'Publicando…' : 'Publicar'}
                            </Button>
                        )}
                    </header>

                    {locked && (
                        <Alert>
                            <Lock />
                            <AlertDescription className="flex flex-wrap items-center justify-between gap-4">
                                <span>Este formulario está publicado. Crea un borrador para modificar sus campos.</span>
                                {canManage && (
                                    <Button
                                        size="sm"
                                        variant="outline"
                                        onClick={() => startDraft.mutate()}
                                        disabled={startDraft.isPending}
                                    >
                                        {startDraft.isPending ? 'Creando…' : 'Crear borrador'}
                                    </Button>
                                )}
                            </AlertDescription>
                        </Alert>
                    )}

                    <Tabs defaultValue="edit" className="flex flex-col gap-8">
                        <TabsList variant="line">
                            <TabsTrigger value="edit">Diseñar</TabsTrigger>
                            <TabsTrigger value="preview">Vista previa</TabsTrigger>
                        </TabsList>

                        <TabsContent value="edit" className="flex flex-col gap-4">
                            <div className="flex justify-end">
                                {canManage && (
                                    <Button variant="outline" size="sm" onClick={startAddField} disabled={locked}>
                                        <Plus />
                                        Agregar campo
                                    </Button>
                                )}
                            </div>
                            <FieldList
                                fields={fields}
                                onEdit={startEditField}
                                onDelete={(field) => deleteField.mutate(field.id)}
                                onReorder={(fieldIds) => reorderFields.mutate(fieldIds)}
                                disabled={locked || !canManage}
                            />
                        </TabsContent>

                        <TabsContent value="preview">
                            {fields.length === 0 ? (
                                <p className="flex flex-col items-center gap-2 py-8 text-center text-sm text-muted-foreground">
                                    <FileText className="size-6" />
                                    Agrega campos para ver la vista previa.
                                </p>
                            ) : (
                                <FormRenderer
                                    fields={fields}
                                    submitLabel="Enviar (vista previa)"
                                    onSubmit={() => toast.info('Esto es solo una vista previa; no se guarda.')}
                                />
                            )}
                        </TabsContent>
                    </Tabs>
                </div>
            )}

            {versionId && (
                <FieldEditorDialog
                    open={showFieldDialog}
                    onOpenChange={setShowFieldDialog}
                    field={editingField}
                    existingKeys={new Set(fields.filter((f) => f.id !== editingField?.id).map((f) => f.key))}
                    saving={saveField.isPending}
                    error={saveField.error ? (saveField.error as ApiError).message : undefined}
                    onSave={(dto) => saveField.mutate(dto)}
                />
            )}
        </AppLayout>
    );
}
