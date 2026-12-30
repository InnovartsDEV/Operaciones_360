import { useQuery } from '@tanstack/react-query';
import { asOrderStageTone, type WasteRequestReportsSummary } from '@repo/shared';
import { useOrderWorkflowStages } from '../api/workflow';
import {
    AlertCircle,
    CheckCircle2,
    FileText,
    Send,
    TrendingUp,
    Users,
    XCircle,
} from 'lucide-react';
import { apiClient, ApiError } from '../../../../lib/api-client';
import { AppLayout } from '../../../../components/AppLayout';
import { StatStrip, type Stat } from '../../../../components/StatStrip';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { Skeleton } from '../../../../components/ui/skeleton';
import { OfflineOrSkeleton } from '../../../../components/pwa/OfflineOrSkeleton';
import { TONE_DOT_CLASS } from '../../../../lib/tone-colors';

function initials(name: string) {
    return name
        .split(/\s+/)
        .slice(0, 2)
        .map((part) => part[0]?.toUpperCase())
        .join('');
}

export function ReportsPage() {
    const { data, isPending, error } = useQuery({
        queryKey: ['waste-requests', 'reports', 'summary'],
        queryFn: () =>
            apiClient.get<WasteRequestReportsSummary>('/api/orders/reports/summary'),
    });
    const stages = useOrderWorkflowStages();
    const byStatus: Record<string, number | undefined> = data?.byStatus ?? {};

    const conversionPct = data ? Math.round(data.conversionRate * 100) : 0;

    const stageByCode = new Map((stages.data?.states ?? []).map((stage) => [stage.code, stage]));
    const statusRows = Object.entries(byStatus)
        .filter(([, count]) => (count ?? 0) > 0)
        .map(([code, count]) => {
            const stage = stageByCode.get(code);
            return {
                code,
                name: stage?.name ?? code,
                tone: asOrderStageTone(stage?.color),
                count: count ?? 0,
            };
        })
        .sort((a, b) => b.count - a.count);
    const statusMax = Math.max(1, ...statusRows.map((row) => row.count));

    const members = [...(data?.byMember ?? [])].sort((a, b) => b.count - a.count);
    const memberMax = Math.max(1, ...members.map((row) => row.count));
    const assignedTotal = members.reduce((sum, row) => sum + row.count, 0);

    const funnel = data
        ? [
              {
                  label: 'Solicitudes totales',
                  value: data.total,
                  barClass: 'bg-muted-foreground/40',
              },
              {
                  label: 'Propuestas enviadas',
                  value: data.proposalsSent,
                  barClass: 'bg-sky-500',
              },
              {
                  label: 'Propuestas aceptadas',
                  value: data.proposalsAccepted,
                  barClass: 'bg-emerald-500',
              },
              {
                  label: 'Convertidas a contrato',
                  value: data.convertedToContract,
                  barClass: 'bg-teal-500',
              },
          ]
        : [];
    const funnelMax = Math.max(1, ...funnel.map((step) => step.value));

    const stats: Stat[] | null = data
        ? [
              {
                  value: data.total,
                  label: 'Solicitudes totales',
                  icon: <FileText className="size-3.5 shrink-0" />,
                  tone: 'sky',
              },
              {
                  value: data.proposalsSent,
                  label: 'Propuestas enviadas',
                  icon: <Send className="size-3.5 shrink-0" />,
                  tone: 'violet',
              },
              {
                  value: data.proposalsAccepted,
                  label: 'Aceptadas',
                  icon: <CheckCircle2 className="size-3.5 shrink-0" />,
                  tone: 'emerald',
              },
              {
                  value: data.proposalsRejected,
                  label: 'Rechazadas',
                  icon: <XCircle className="size-3.5 shrink-0" />,
                  tone: 'rose',
              },
              {
                  value: `${conversionPct}%`,
                  label: 'Conversión a contrato',
                  icon: <TrendingUp className="size-3.5 shrink-0" />,
                  tone: 'amber',
              },
          ]
        : null;

    return (
        <AppLayout breadcrumbs={[{ label: 'Inicio', to: '/organizations' }, { label: 'Reportes' }]}>
            <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-semibold text-foreground">Reportes</h1>
                    <p className="mt-1 text-sm text-muted-foreground">
                        Panorama de solicitudes, propuestas y conversión a contratos.
                    </p>
                </div>
            </div>

            {error && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {(error as ApiError).message ?? 'No se pudieron cargar los reportes.'}
                    </AlertDescription>
                </Alert>
            )}

            {isPending && (
                <OfflineOrSkeleton>
                    <div className="flex flex-col gap-4">
                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                            {Array.from({ length: 5 }).map((_, i) => (
                                <Skeleton key={i} className="h-20 w-full" />
                            ))}
                        </div>
                        <div className="grid gap-4 lg:grid-cols-2">
                            <Skeleton className="h-64 w-full" />
                            <Skeleton className="h-64 w-full" />
                        </div>
                    </div>
                </OfflineOrSkeleton>
            )}

            {data && (
                <>
                    {stats && <StatStrip stats={stats} />}

                    <div className="grid gap-4 lg:grid-cols-2">
                        <section className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
                            <div className="flex flex-wrap items-start justify-between gap-3">
                                <div>
                                    <h2 className="text-sm font-semibold text-foreground">
                                        Embudo de conversión
                                    </h2>
                                    <p className="mt-0.5 text-xs text-muted-foreground">
                                        De la solicitud al contrato.
                                    </p>
                                </div>
                                <div className="flex flex-col items-end">
                                    <span className="text-2xl font-semibold tabular-nums text-foreground">
                                        {conversionPct}%
                                    </span>
                                    <span className="text-[11px] text-muted-foreground">
                                        conversión
                                    </span>
                                </div>
                            </div>

                            <div className="flex flex-col gap-3">
                                {funnel.map((step) => {
                                    const pct =
                                        data.total > 0
                                            ? Math.round((step.value / data.total) * 100)
                                            : 0;
                                    return (
                                        <div key={step.label} className="flex flex-col gap-1.5">
                                            <div className="flex items-center justify-between gap-2 text-sm">
                                                <span className="text-muted-foreground">
                                                    {step.label}
                                                </span>
                                                <span className="flex items-baseline gap-1.5">
                                                    <span className="font-semibold tabular-nums text-foreground">
                                                        {step.value}
                                                    </span>
                                                    <span className="text-xs tabular-nums text-muted-foreground">
                                                        {pct}%
                                                    </span>
                                                </span>
                                            </div>
                                            <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                                                <div
                                                    className={`h-full rounded-full ${step.barClass}`}
                                                    style={{
                                                        width: `${Math.max(
                                                            0,
                                                            Math.min(
                                                                100,
                                                                (step.value / funnelMax) * 100,
                                                            ),
                                                        )}%`,
                                                    }}
                                                    aria-hidden="true"
                                                />
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </section>

                        <section className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
                            <div className="flex items-start justify-between gap-3">
                                <div>
                                    <h2 className="text-sm font-semibold text-foreground">
                                        Solicitudes por estado
                                    </h2>
                                    <p className="mt-0.5 text-xs text-muted-foreground">
                                        Distribución actual de las {data.total} solicitudes.
                                    </p>
                                </div>
                            </div>

                            {statusRows.length === 0 ? (
                                <p className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
                                    Todavía no hay solicitudes para mostrar.
                                </p>
                            ) : (
                                <ul className="flex flex-col gap-3">
                                    {statusRows.map((row) => {
                                        const pct = data.total
                                            ? Math.round((row.count / data.total) * 100)
                                            : 0;
                                        return (
                                            <li key={row.code} className="flex flex-col gap-1.5">
                                                <div className="flex items-center justify-between gap-2 text-sm">
                                                    <span className="flex min-w-0 items-center gap-2">
                                                        <span
                                                            className={`size-2 shrink-0 rounded-full ${TONE_DOT_CLASS[row.tone]}`}
                                                            aria-hidden="true"
                                                        />
                                                        <span className="truncate text-foreground">
                                                            {row.name}
                                                        </span>
                                                    </span>
                                                    <span className="flex shrink-0 items-baseline gap-1.5">
                                                        <span className="font-semibold tabular-nums text-foreground">
                                                            {row.count}
                                                        </span>
                                                        <span className="text-xs tabular-nums text-muted-foreground">
                                                            {pct}%
                                                        </span>
                                                    </span>
                                                </div>
                                                <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                                                    <div
                                                        className={`h-full rounded-full ${TONE_DOT_CLASS[row.tone]}`}
                                                        style={{
                                                            width: `${(row.count / statusMax) * 100}%`,
                                                        }}
                                                        aria-hidden="true"
                                                    />
                                                </div>
                                            </li>
                                        );
                                    })}
                                </ul>
                            )}
                        </section>
                    </div>

                    <section className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="flex items-center gap-2">
                                <Users className="size-4 text-primary" aria-hidden="true" />
                                <div>
                                    <h2 className="text-sm font-semibold text-foreground">
                                        Solicitudes por comercial
                                    </h2>
                                    <p className="mt-0.5 text-xs text-muted-foreground">
                                        Carga actual por responsable asignado.
                                    </p>
                                </div>
                            </div>
                            {members.length > 0 && (
                                <span className="text-xs text-muted-foreground">
                                    {assignedTotal} asignadas a {members.length}{' '}
                                    {members.length === 1 ? 'comercial' : 'comerciales'}
                                </span>
                            )}
                        </div>

                        {members.length === 0 ? (
                            <p className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
                                No hay solicitudes asignadas todavía.
                            </p>
                        ) : (
                            <ul className="grid gap-x-8 gap-y-3 md:grid-cols-2">
                                {members.map((row) => {
                                    const pct = data.total
                                        ? Math.round((row.count / data.total) * 100)
                                        : 0;
                                    return (
                                        <li key={row.memberId} className="flex flex-col gap-1.5">
                                            <div className="flex items-center justify-between gap-2 text-sm">
                                                <span className="flex min-w-0 items-center gap-2">
                                                    <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-[10px] font-semibold text-muted-foreground">
                                                        {initials(row.memberName)}
                                                    </span>
                                                    <span className="truncate text-foreground">
                                                        {row.memberName}
                                                    </span>
                                                </span>
                                                <span className="flex shrink-0 items-baseline gap-1.5">
                                                    <span className="font-semibold tabular-nums text-foreground">
                                                        {row.count}
                                                    </span>
                                                    <span className="text-xs tabular-nums text-muted-foreground">
                                                        {pct}%
                                                    </span>
                                                </span>
                                            </div>
                                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                                                <div
                                                    className="h-full rounded-full bg-primary"
                                                    style={{
                                                        width: `${(row.count / memberMax) * 100}%`,
                                                    }}
                                                    aria-hidden="true"
                                                />
                                            </div>
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                    </section>
                </>
            )}
        </AppLayout>
    );
}
