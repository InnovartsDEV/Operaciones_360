import { useState } from 'react';
import { createFileRoute, redirect } from '@tanstack/react-router';
import { useMutation, useQuery } from '@tanstack/react-query';
import type { Form, FormVersion } from '@repo/shared';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { apiClient, ApiError } from '../lib/api-client';
import { requirePermission } from '../lib/route-guards';
import { AppLayout } from '../components/AppLayout';
import { Alert, AlertDescription } from '../components/ui/alert';
import { Skeleton } from '../components/ui/skeleton';
import { Button } from '../components/ui/button';
import { FormRenderer } from '../components/form-renderer/FormRenderer';
import { formsQueryKey } from '../components/forms/FormForm';
import { OfflineOrSkeleton } from '../components/pwa/OfflineOrSkeleton';
import { isBrowserOffline } from '../lib/offline';

type FormDetail = Form & { publishedVersion: FormVersion | null };

export const Route = createFileRoute('/forms_/$formId/fill')({
    beforeLoad: async ({ context }) => {
        if (isBrowserOffline()) throw redirect({ to: '/forms' });
        await requirePermission(context.queryClient, 'formSubmission', 'create');
    },
    component: FormFillPage,
});

function FormFillPage() {
    const { formId } = Route.useParams();
    const [submitted, setSubmitted] = useState(false);

    const { data: form, isPending, error } = useQuery({
        queryKey: [...formsQueryKey, formId] as const,
        queryFn: () => apiClient.get<FormDetail>(`/api/forms/${formId}`),
    });

    const submit = useMutation({
        mutationFn: (data: Record<string, unknown>) =>
            apiClient.post(`/api/forms/${formId}/submissions`, { data }),
        onSuccess: () => setSubmitted(true),
    });

    return (
        <AppLayout
            breadcrumbs={[
                { label: 'Inicio', to: '/organizations' },
                { label: 'Formularios', to: '/forms' },
                { label: form?.name ?? 'Responder formulario' },
            ]}
        >
            <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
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

                {form && !form.active && (
                    <Alert variant="destructive">
                        <AlertCircle />
                        <AlertDescription>Este formulario no está aceptando respuestas.</AlertDescription>
                    </Alert>
                )}

                {form && form.active && !form.publishedVersion && (
                    <Alert>
                        <AlertCircle />
                        <AlertDescription>Este formulario todavía no ha sido publicado.</AlertDescription>
                    </Alert>
                )}

                {form && (
                    <header className="flex flex-col gap-1">
                        <h1 className="text-2xl font-semibold text-foreground">{form.name}</h1>
                        {form.description && <p className="text-sm text-muted-foreground">{form.description}</p>}
                    </header>
                )}

                {submit.error && (
                    <Alert variant="destructive">
                        <AlertCircle />
                        <AlertDescription>
                            {(submit.error as ApiError).message ?? 'No se pudo enviar la respuesta.'}
                        </AlertDescription>
                    </Alert>
                )}

                {submitted ? (
                    <Alert>
                        <CheckCircle2 />
                        <AlertDescription className="flex flex-wrap items-center justify-between gap-4">
                            <span>Tu respuesta fue enviada.</span>
                            <Button size="sm" variant="outline" onClick={() => setSubmitted(false)}>
                                Enviar otra respuesta
                            </Button>
                        </AlertDescription>
                    </Alert>
                ) : (
                    form?.active &&
                    form.publishedVersion && (
                        <FormRenderer
                            fields={form.publishedVersion.fields}
                            submitting={submit.isPending}
                            onSubmit={(data) => submit.mutate(data)}
                        />
                    )
                )}
            </div>
        </AppLayout>
    );
}
