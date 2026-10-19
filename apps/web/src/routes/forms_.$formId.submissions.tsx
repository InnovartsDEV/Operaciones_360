import { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import type { Form, FormField, FormSubmission, FormVersion } from '@repo/shared';
import { AlertCircle, Eye } from 'lucide-react';
import { apiClient, ApiError } from '../lib/api-client';
import { requirePermission } from '../lib/route-guards';
import { AppLayout } from '../components/AppLayout';
import { Alert, AlertDescription } from '../components/ui/alert';
import { Skeleton } from '../components/ui/skeleton';
import { Table, TableHeader, TableRow, TableHead, TableCell, TableBody } from '../components/ui/table';
import { DialogHeader, DialogTitle } from '../components/ui/dialog';
import { ResponsiveDialog, ResponsiveDialogContent } from '@/components/responsive-dialog';
import { formsQueryKey } from '../components/forms/FormForm';
import { OfflineOrSkeleton } from '../components/pwa/OfflineOrSkeleton';
import { RowActions } from '../components/row-actions';

type FormDetail = Form & { editingVersion: FormVersion | null };

export const Route = createFileRoute('/forms_/$formId/submissions')({
    beforeLoad: async ({ context }) => {
        await requirePermission(context.queryClient, 'formSubmission', 'read');
    },
    component: FormSubmissionsPage,
});

function formatDate(value: string) {
    return new Date(value).toLocaleString('es-CO', { dateStyle: 'medium', timeStyle: 'short' });
}

function SubmissionDialog({
    submission,
    fieldsByKey,
    onOpenChange,
}: {
    submission: FormSubmission | null;
    fieldsByKey: Map<string, FormField>;
    onOpenChange: (open: boolean) => void;
}) {
    return (
        <ResponsiveDialog open={!!submission} onOpenChange={onOpenChange}>
            <ResponsiveDialogContent size="form">
                <DialogHeader>
                    <DialogTitle>Respuesta</DialogTitle>
                </DialogHeader>
                <div className="flex flex-col gap-3">
                    {submission &&
                        Object.entries(submission.data).map(([key, value]) => (
                            <div key={key} className="grid gap-1">
                                <span className="text-xs font-medium text-muted-foreground">
                                    {fieldsByKey.get(key)?.label ?? key}
                                </span>
                                <span className="text-sm text-foreground">
                                    {Array.isArray(value) ? value.join(', ') : String(value ?? '—')}
                                </span>
                            </div>
                        ))}
                </div>
            </ResponsiveDialogContent>
        </ResponsiveDialog>
    );
}

function FormSubmissionsPage() {
    const { formId } = Route.useParams();

    const { data: form } = useQuery({
        queryKey: [...formsQueryKey, formId] as const,
        queryFn: () => apiClient.get<FormDetail>(`/api/forms/${formId}`),
    });

    const {
        data: submissions,
        isPending,
        error,
    } = useQuery({
        queryKey: [...formsQueryKey, formId, 'submissions'] as const,
        queryFn: () => apiClient.get<FormSubmission[]>(`/api/forms/${formId}/submissions`),
    });

    const [viewing, setViewing] = useState<FormSubmission | null>(null);

    const fieldsByKey = new Map((form?.editingVersion?.fields ?? []).map((field) => [field.key, field]));

    return (
        <AppLayout
            breadcrumbs={[
                { label: 'Inicio', to: '/organizations' },
                { label: 'Formularios', to: '/forms' },
                { label: form?.name ?? 'Respuestas' },
            ]}
        >
            <h1 className="text-2xl font-semibold text-foreground">Respuestas{form ? `: ${form.name}` : ''}</h1>

            {!!error && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {(error as ApiError).message ?? 'No se pudieron cargar las respuestas.'}
                    </AlertDescription>
                </Alert>
            )}

            {isPending && (
                <OfflineOrSkeleton>
                    <div className="flex flex-col gap-2">
                        <Skeleton className="h-10 w-full" />
                        <Skeleton className="h-10 w-full" />
                    </div>
                </OfflineOrSkeleton>
            )}

            {!isPending && (!submissions || submissions.length === 0) && (
                <p className="py-8 text-center text-sm text-muted-foreground">Todavía no hay respuestas.</p>
            )}

            {!!submissions?.length && (
                <div className="rounded-lg border border-border">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Acciones</TableHead>
                                <TableHead>Fecha</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {submissions.map((submission) => (
                                <TableRow key={submission.id}>
                                    <TableCell>
                                        <RowActions
                                            label="Acciones de la respuesta"
                                            items={[
                                                {
                                                    label: 'Ver respuesta',
                                                    icon: Eye,
                                                    onSelect: () => setViewing(submission),
                                                },
                                            ]}
                                        />
                                    </TableCell>
                                    <TableCell>{formatDate(submission.createdAt)}</TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </div>
            )}

            <SubmissionDialog submission={viewing} fieldsByKey={fieldsByKey} onOpenChange={(open) => !open && setViewing(null)} />
        </AppLayout>
    );
}
