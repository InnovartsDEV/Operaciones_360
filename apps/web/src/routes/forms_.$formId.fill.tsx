import { useState } from 'react';
import { createFileRoute, redirect } from '@tanstack/react-router';
import { useMutation, useQuery } from '@tanstack/react-query';
import type { Form, FormVersion } from '@repo/shared';
import { AlertCircle, CheckCircle2, ClipboardList } from 'lucide-react';
import { apiClient, ApiError } from '../lib/api-client';
import { requirePermission } from '../lib/route-guards';
import { AppLayout } from '../components/AppLayout';
import { Alert, AlertDescription } from '../components/ui/alert';
import { Badge } from '../components/ui/badge';
import { Skeleton } from '../components/ui/skeleton';
import { Button } from '../components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '../components/ui/card';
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
            <div className="relative flex flex-1 flex-col justify-center">
                <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -inset-4 overflow-hidden md:-inset-6"
                    style={{
                        backgroundImage:
                            'radial-gradient(80% 70% at 10% -10%, color-mix(in oklab, var(--primary) 26%, transparent) 0%, transparent 75%), ' +
                            'radial-gradient(65% 65% at 110% 15%, color-mix(in oklab, var(--secondary) 20%, transparent) 0%, transparent 72%), ' +
                            'radial-gradient(85% 80% at 85% 110%, color-mix(in oklab, var(--secondary) 30%, transparent) 0%, transparent 78%)',
                    }}
                />

                <div className="relative mx-auto flex w-full max-w-2xl 2xl:max-w-3xl flex-col gap-4">
                    {isPending && (
                        <OfflineOrSkeleton>
                            <Card>
                                <CardHeader>
                                    <Skeleton className="h-6 w-1/2" />
                                    <Skeleton className="h-4 w-3/4" />
                                </CardHeader>
                                <CardContent className="flex flex-col gap-4">
                                    <Skeleton className="h-10 w-full" />
                                    <Skeleton className="h-10 w-full" />
                                    <Skeleton className="h-24 w-full" />
                                </CardContent>
                            </Card>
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
                        <Card className="overflow-hidden shadow-2xl">
                            <CardHeader className="gap-3 border-b py-2 ">
                                <div className="flex items-center place-items-center place-content-center flex-col gap-3">
                                    <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                                        <ClipboardList className="size-6" />
                                    </span>
                                    <div className="flex min-w-0 flex-col gap-1.5 items-center">
                                        <CardTitle className="text-2xl text-center font-semibold tracking-tight text-balance sm:text-3xl lg:text-4xl 2xl:max-w-2xl">
                                            {form.name}
                                        </CardTitle>
                                        {form.description && (
                                            <CardDescription className="text-base text-pretty 2xl:max-w-lg text-center">
                                                {form.description}
                                            </CardDescription>
                                        )}
                                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                                            <Badge
                                                variant="outline"
                                                className="font-mono text-[11px]"
                                            >
                                                {form.code}
                                            </Badge>
                                            {form.publishedVersion && (
                                                <Badge variant="secondary">
                                                    Versión {form.publishedVersion.version}
                                                </Badge>
                                            )}
                                            {!form.active && (
                                                <Badge variant="destructive">Inactivo</Badge>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            </CardHeader>

                            <CardContent className="pt-5">
                                {!form.active && (
                                    <Alert variant="destructive" className="mb-5">
                                        <AlertCircle />
                                        <AlertDescription>
                                            Este formulario no está aceptando respuestas.
                                        </AlertDescription>
                                    </Alert>
                                )}

                                {form.active && !form.publishedVersion && (
                                    <Alert className="mb-5">
                                        <AlertCircle />
                                        <AlertDescription>
                                            Este formulario todavía no ha sido publicado.
                                        </AlertDescription>
                                    </Alert>
                                )}

                                {submit.error && (
                                    <Alert variant="destructive" className="mb-5">
                                        <AlertCircle />
                                        <AlertDescription>
                                            {(submit.error as ApiError).message ??
                                                'No se pudo enviar la respuesta.'}
                                        </AlertDescription>
                                    </Alert>
                                )}

                                {submitted ? (
                                    <div className="flex flex-col items-center gap-4 py-10 text-center">
                                        <span className="flex size-12 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                                            <CheckCircle2 className="size-6" />
                                        </span>
                                        <div className="flex flex-col gap-1">
                                            <p className="text-base font-medium text-foreground">
                                                ¡Respuesta enviada!
                                            </p>
                                            <p className="text-sm text-muted-foreground">
                                                Gracias, tu respuesta fue registrada correctamente.
                                            </p>
                                        </div>
                                        <Button
                                            size="sm"
                                            variant="outline"
                                            onClick={() => setSubmitted(false)}
                                        >
                                            Enviar otra respuesta
                                        </Button>
                                    </div>
                                ) : (
                                    form.active &&
                                    form.publishedVersion && (
                                        <FormRenderer
                                            fields={form.publishedVersion.fields}
                                            submitting={submit.isPending}
                                            onSubmit={(data) => submit.mutate(data)}
                                        />
                                    )
                                )}
                            </CardContent>
                        </Card>
                    )}
                </div>
            </div>
        </AppLayout>
    );
}
