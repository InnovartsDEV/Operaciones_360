import { createFileRoute } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import {
    WASTE_REQUEST_DISPLAY_STATUSES,
    WASTE_REQUEST_STATUS_LABEL,
    type WasteRequestReportsSummary,
    type WasteRequestStatus,
} from '@repo/shared';
import { AlertCircle, CheckCircle2, FileText, TrendingUp, XCircle } from 'lucide-react';
import { apiClient, ApiError } from '../lib/api-client';
import { requirePermission } from '../lib/route-guards';
import { AppLayout } from '../components/AppLayout';
import { Alert, AlertDescription } from '../components/ui/alert';
import { Skeleton } from '../components/ui/skeleton';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Table, TableHeader, TableRow, TableHead, TableCell, TableBody } from '../components/ui/table';
import { OfflineOrSkeleton } from '../components/pwa/OfflineOrSkeleton';

export const Route = createFileRoute('/reports')({
    beforeLoad: async ({ context }) => {
        await requirePermission(context.queryClient, 'reports', 'read');
    },
    component: ReportsPage,
});

const STATUS_ORDER = WASTE_REQUEST_DISPLAY_STATUSES.filter(
    (status): status is WasteRequestStatus => status !== 'PENDIENTE_PROGRAMACION',
);

function StatCard({
    icon: Icon,
    label,
    value,
}: {
    icon: React.ComponentType<{ className?: string }>;
    label: string;
    value: string;
}) {
    return (
        <Card size="sm">
            <CardHeader className="flex-row items-center justify-between gap-3 space-y-0">
                <CardDescription>{label}</CardDescription>
                <Icon className="size-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
                <span className="text-2xl font-semibold text-foreground">{value}</span>
            </CardContent>
        </Card>
    );
}

function ReportsPage() {
    const { data, isPending, error } = useQuery({
        queryKey: ['waste-requests', 'reports', 'summary'],
        queryFn: () =>
            apiClient.get<WasteRequestReportsSummary>('/api/waste-requests/reports/summary'),
    });

    return (
        <AppLayout breadcrumbs={[{ label: 'Inicio', to: '/organizations' }, { label: 'Reportes' }]}>
            <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-semibold text-foreground">Reportes</h1>
                    <p className="text-sm text-muted-foreground">
                        Indicadores de solicitudes, propuestas y conversión a contratos.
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
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                        {Array.from({ length: 4 }).map((_, i) => (
                            <Skeleton key={i} className="h-24 w-full" />
                        ))}
                    </div>
                </OfflineOrSkeleton>
            )}

            {data && (
                <>
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                        <StatCard icon={FileText} label="Propuestas enviadas" value={String(data.proposalsSent)} />
                        <StatCard
                            icon={CheckCircle2}
                            label="Propuestas aceptadas"
                            value={String(data.proposalsAccepted)}
                        />
                        <StatCard icon={XCircle} label="Propuestas rechazadas" value={String(data.proposalsRejected)} />
                        <StatCard
                            icon={TrendingUp}
                            label="Conversión a contrato"
                            value={`${Math.round(data.conversionRate * 100)}%`}
                        />
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                        <Card size="sm">
                            <CardHeader>
                                <CardTitle>Solicitudes por estado</CardTitle>
                                <CardDescription>Total: {data.total}</CardDescription>
                            </CardHeader>
                            <CardContent>
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Estado</TableHead>
                                            <TableHead className="text-right">Cantidad</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {STATUS_ORDER.filter((status) => (data.byStatus[status] ?? 0) > 0).map(
                                            (status) => (
                                                <TableRow key={status}>
                                                    <TableCell>{WASTE_REQUEST_STATUS_LABEL[status]}</TableCell>
                                                    <TableCell className="text-right">{data.byStatus[status]}</TableCell>
                                                </TableRow>
                                            ),
                                        )}
                                    </TableBody>
                                </Table>
                            </CardContent>
                        </Card>

                        <Card size="sm">
                            <CardHeader>
                                <CardTitle>Solicitudes por comercial</CardTitle>
                                <CardDescription>Asignadas actualmente</CardDescription>
                            </CardHeader>
                            <CardContent>
                                {data.byMember.length === 0 ? (
                                    <p className="text-sm text-muted-foreground">
                                        No hay solicitudes asignadas todavía.
                                    </p>
                                ) : (
                                    <Table>
                                        <TableHeader>
                                            <TableRow>
                                                <TableHead>Comercial</TableHead>
                                                <TableHead className="text-right">Cantidad</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {data.byMember.map((row) => (
                                                <TableRow key={row.memberId}>
                                                    <TableCell>{row.memberName}</TableCell>
                                                    <TableCell className="text-right">{row.count}</TableCell>
                                                </TableRow>
                                            ))}
                                        </TableBody>
                                    </Table>
                                )}
                            </CardContent>
                        </Card>
                    </div>
                </>
            )}
        </AppLayout>
    );
}
