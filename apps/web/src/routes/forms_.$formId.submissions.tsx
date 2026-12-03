import { formatDateTime } from '@/lib/date-time';
import { useMemo, useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import type { Form, FormSubmission, FormVersion } from '@repo/shared';
import {
    AlertCircle,
    ChevronLeft,
    ChevronRight,
    ClipboardList,
    Inbox,
} from 'lucide-react';
import { apiClient, ApiError } from '../lib/api-client';
import { requirePermission } from '../lib/route-guards';
import { AppLayout } from '../components/AppLayout';
import { Alert, AlertDescription } from '../components/ui/alert';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '../components/ui/card';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '../components/ui/select';
import { Skeleton } from '../components/ui/skeleton';
import { formsQueryKey } from '../components/forms/FormForm';
import { OfflineOrSkeleton } from '../components/pwa/OfflineOrSkeleton';

type FormDetail = Form & { editingVersion: FormVersion | null };

export const Route = createFileRoute('/forms_/$formId/submissions')({
    beforeLoad: async ({ context }) => {
        await requirePermission(context.queryClient, 'formSubmission', 'read');
    },
    component: FormSubmissionsPage,
});

function formatDate(value: string) {
    return formatDateTime(value, { dateStyle: 'medium', timeStyle: 'short' });
}

function formatAnswer(value: unknown) {
    if (value === null || value === undefined || value === '') return '—';
    if (Array.isArray(value)) return value.join(', ');
    if (typeof value === 'boolean') return value ? 'Sí' : 'No';
    return String(value);
}

function FormSubmissionsPage() {
    const { formId } = Route.useParams();
    const [selectedId, setSelectedId] = useState<string | null>(null);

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

    const selected =
        submissions?.find((submission) => submission.id === selectedId) ?? submissions?.[0] ?? null;
    const selectedIndex = selected
        ? (submissions?.findIndex((submission) => submission.id === selected.id) ?? -1)
        : -1;
    const total = submissions?.length ?? 0;

    const answers = useMemo(() => {
        if (!selected) return [];
        const fields = [...(form?.editingVersion?.fields ?? [])].sort((a, b) => a.order - b.order);
        const rows: { key: string; label: string; value: string }[] = [];
        const seen = new Set<string>();

        for (const field of fields) {
            if (!(field.key in selected.data)) continue;
            seen.add(field.key);
            rows.push({
                key: field.key,
                label: field.label,
                value: formatAnswer(selected.data[field.key]),
            });
        }
        for (const [key, value] of Object.entries(selected.data)) {
            if (seen.has(key)) continue;
            rows.push({ key, label: key, value: formatAnswer(value) });
        }
        return rows;
    }, [form?.editingVersion?.fields, selected]);

    function move(delta: number) {
        if (!submissions) return;
        const next = submissions[selectedIndex + delta];
        if (next) setSelectedId(next.id);
    }

    return (
        <AppLayout
            breadcrumbs={[
                { label: 'Inicio', to: '/organizations' },
                { label: 'Formularios', to: '/forms' },
                { label: form?.name ?? 'Respuestas' },
            ]}
        >
            <div className="relative flex flex-1 flex-col">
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
                    {!!error && (
                        <Alert variant="destructive">
                            <AlertCircle />
                            <AlertDescription>
                                {(error as ApiError).message ??
                                    'No se pudieron cargar las respuestas.'}
                            </AlertDescription>
                        </Alert>
                    )}

                    {isPending && (
                        <OfflineOrSkeleton>
                            <Card>
                                <CardHeader>
                                    <Skeleton className="h-6 w-1/2" />
                                    <Skeleton className="h-4 w-3/4" />
                                </CardHeader>
                                <CardContent className="flex flex-col gap-4">
                                    <Skeleton className="h-14 w-full" />
                                    <Skeleton className="h-14 w-full" />
                                    <Skeleton className="h-14 w-full" />
                                </CardContent>
                            </Card>
                        </OfflineOrSkeleton>
                    )}

                    {!isPending && selected && (
                        <div className="sticky top-14 z-20 flex items-center gap-2 rounded-lg border border-border bg-card p-2">
                            <Button
                                variant="outline"
                                size="icon-sm"
                                onClick={() => move(-1)}
                                disabled={selectedIndex <= 0}
                                aria-label="Respuesta anterior"
                            >
                                <ChevronLeft />
                            </Button>
                            <Select
                                value={selected.id}
                                onValueChange={(value) => setSelectedId(value)}
                            >
                                <SelectTrigger
                                    className="min-w-0 flex-1"
                                    aria-label="Seleccionar respuesta"
                                >
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {(submissions ?? []).map((submission, index) => (
                                        <SelectItem key={submission.id} value={submission.id}>
                                            Respuesta {index + 1} · {formatDate(submission.createdAt)}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            <Badge variant="outline" className="shrink-0 tabular-nums">
                                {selectedIndex + 1} de {total}
                            </Badge>
                            <Button
                                variant="outline"
                                size="icon-sm"
                                onClick={() => move(1)}
                                disabled={selectedIndex >= total - 1}
                                aria-label="Respuesta siguiente"
                            >
                                <ChevronRight />
                            </Button>
                        </div>
                    )}

                    {!isPending && form && (
                        <Card className="overflow-hidden shadow-2xl">
                            <CardHeader className="gap-3 border-b py-2">
                                <div className="flex flex-col items-center gap-3">
                                    <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                                        <ClipboardList className="size-6" />
                                    </span>
                                    <div className="flex min-w-0 flex-col items-center gap-1.5">
                                        <CardTitle className="text-2xl text-center font-semibold tracking-tight text-balance sm:text-3xl lg:text-4xl 2xl:max-w-2xl">
                                            {form.name}
                                        </CardTitle>
                                        <CardDescription className="text-base text-pretty 2xl:max-w-lg text-center">
                                            {form.description ??
                                                'Respuestas recibidas del formulario.'}
                                        </CardDescription>
                                        <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1">
                                            <Badge
                                                variant="outline"
                                                className="font-mono text-[11px]"
                                            >
                                                {form.code}
                                            </Badge>
                                            <Badge variant="secondary">
                                                {total} respuesta{total === 1 ? '' : 's'}
                                            </Badge>
                                            {selected && (
                                                <Badge variant="outline">
                                                    {formatDate(selected.createdAt)}
                                                </Badge>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            </CardHeader>

                            <CardContent className="pt-5">
                                {!total && (
                                    <div className="flex flex-col items-center gap-3 py-10 text-center">
                                        <span className="flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
                                            <Inbox className="size-5" />
                                        </span>
                                        <div className="flex flex-col gap-1">
                                            <p className="text-base font-medium text-foreground">
                                                Todavía no hay respuestas
                                            </p>
                                            <p className="text-sm text-muted-foreground">
                                                Cuando alguien responda este formulario, aparecerá aquí.
                                            </p>
                                        </div>
                                    </div>
                                )}

                                {selected && (
                                    <div className="flex flex-col gap-4">
                                        {answers.map((answer) => (
                                            <div key={answer.key} className="grid gap-1.5">
                                                <span className="text-xs font-medium text-muted-foreground">
                                                    {answer.label}
                                                </span>
                                                <div className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm break-words whitespace-pre-wrap text-foreground">
                                                    {answer.value}
                                                </div>
                                            </div>
                                        ))}
                                        {!answers.length && (
                                            <p className="text-sm text-muted-foreground">
                                                Esta respuesta no tiene datos.
                                            </p>
                                        )}
                                    </div>
                                )}
                            </CardContent>
                        </Card>
                    )}
                </div>
            </div>
        </AppLayout>
    );
}
